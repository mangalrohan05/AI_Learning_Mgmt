import { HumanMessage, SystemMessage, AIMessage, BaseMessage } from '@langchain/core/messages';
import { z } from 'zod';
import {
  chatModel,
  longOutputModel,
  invokeStructuredJson,
  handleAiError,
  trackedModelInvoke,
  GEMINI_CHAT_MODEL,
} from './ai';
import { aiTelemetry } from './telemetry';

export type CurriculumSourceInputType = 'SYLLABUS' | 'TOPIC' | 'MATERIALS' | 'HYBRID';
export type TeachingDepthLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXAM_PREP';
export type DeepDiveMode = 'deeper' | 'simplify' | 'example' | 'custom';

export const BlueprintLessonSchema = z.object({
  title: z.string().min(1),
  estimatedMinutes: z.number().int().min(5).max(90).optional(),
  learningObjectives: z.array(z.string().min(1)).min(1).max(5),
  searchQueries: z.array(z.string().min(1)).min(1).max(4),
});

export const BlueprintModuleSchema = z.object({
  moduleTitle: z.string().min(1),
  lessons: z.array(BlueprintLessonSchema).min(1).max(8),
});

export const CurriculumBlueprintSchema = z.object({
  title: z.string().min(1),
  overview: z.string().min(1),
  modules: z.array(BlueprintModuleSchema).min(1).max(8),
});

export type CurriculumBlueprint = z.infer<typeof CurriculumBlueprintSchema>;

export const MicroCheckItemSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  correctAnswer: z.number().int().min(0).max(3),
  explanation: z.string().min(1),
  conceptTag: z.string().min(1),
});

export const LessonRecapAndCheckSchema = z.object({
  subRecap: z.string().min(1),
  microCheck: z.array(MicroCheckItemSchema).min(1).max(2),
});

export type MicroCheckItem = z.infer<typeof MicroCheckItemSchema>;
export type LessonRecapAndCheck = z.infer<typeof LessonRecapAndCheckSchema>;

const LEVEL_GUIDANCE: Record<TeachingDepthLevel, string> = {
  BEGINNER:
    'Start from first principles with everyday intuition, avoid assuming prior jargon, and define every technical term on first use.',
  INTERMEDIATE:
    'Balance clear conceptual intuition with rigorous mechanisms, standard notation, and practical examples.',
  ADVANCED:
    'Go straight to formal mechanics, derivations, edge cases, invariants, trade-offs, and nuanced failure modes.',
  EXAM_PREP:
    'Emphasize high-yield definitions, step-by-step problem solving, formula usage, common exam traps, and comparison tables.',
};

const DEEP_DIVE_INSTRUCTIONS: Record<DeepDiveMode, string> = {
  deeper:
    'Provide a rigorous technical deeper dive: formal details, edge cases, complexity/trade-offs, or underlying mechanisms not fully expanded in the main lesson.',
  simplify:
    'Re-explain the hardest parts of this lesson in simple plain language with an everyday analogy and a step-by-step breakdown.',
  example:
    'Provide a completely new worked example (different from earlier ones), solved step-by-step from setup to final answer.',
  custom:
    'Address the learner’s specific request directly and thoroughly while staying anchored to this lesson.',
};

function extractStreamText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part && typeof (part as any).text === 'string') {
          return (part as any).text;
        }
        return '';
      })
      .join('');
  }
  return '';
}

/**
 * Stage A: Generates a structured Curriculum Blueprint (Modules -> Ordered Parts)
 * from a topic, pasted syllabus, uploaded material outlines, or hybrid input.
 */
export async function generateCurriculumBlueprint(input: {
  sourceType: CurriculumSourceInputType;
  courseTitle: string;
  level: TeachingDepthLevel;
  topic?: string;
  syllabusText?: string;
  materialOutlines?: string[];
}): Promise<CurriculumBlueprint> {
  const systemPrompt = `You are a master curriculum designer creating a structured, step-by-step teaching roadmap.
Break the subject into logical Modules containing focused Lesson Parts (aim for 4 to 12 total lesson parts depending on scope).
Each single Lesson Part must be small enough to be taught deeply in one focused reading (10-25 minutes), NOT a broad umbrella chapter.
Teaching depth: ${input.level} — ${LEVEL_GUIDANCE[input.level]}

Return valid JSON matching this schema:
{
  "title": string (clear course/track title),
  "overview": string (2-3 concise sentences explaining the learning progression),
  "modules": [
    {
      "moduleTitle": string (e.g. "Module 1: Foundations"),
      "lessons": [
        {
          "title": string (concise part title),
          "estimatedMinutes": integer (5-45),
          "learningObjectives": array of 2-4 concrete learning objectives for THIS part only,
          "searchQueries": array of 2-4 short keyword phrases to search course notes for THIS part
        }
      ]
    }
  ]
}`;

  const materialSection =
    input.materialOutlines && input.materialOutlines.length > 0
      ? `\nUploaded Course Materials:\n${input.materialOutlines.join('\n\n').slice(0, 12000)}`
      : '';

  const userPrompt = `Course: ${input.courseTitle}
Input Mode: ${input.sourceType}
${input.topic ? `Topic / Goal:\n${input.topic.trim()}\n` : ''}${
    input.syllabusText ? `Syllabus / Outline:\n${input.syllabusText.trim().slice(0, 12000)}\n` : ''
  }${materialSection}
Design the modular step-by-step learning blueprint JSON now:`;

  return await invokeStructuredJson(
    systemPrompt,
    userPrompt,
    CurriculumBlueprintSchema,
    longOutputModel
  );
}

/**
 * Stage B: Streams thorough step-by-step teaching for a single LessonUnit
 * using O(1) bounded rolling state + targeted RAG excerpts.
 */
export async function streamLessonContent(params: {
  trackTitle: string;
  level: TeachingDepthLevel;
  outlineTitles: string[];
  unit: {
    orderIndex: number;
    moduleTitle: string;
    title: string;
    learningObjectives: string[];
  };
  priorRecaps: { title: string; recap: string }[];
  weakAreas: string[];
  courseContexts: { materialName: string; content: string }[];
  onChunk: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const {
    trackTitle,
    level,
    outlineTitles,
    unit,
    priorRecaps,
    weakAreas,
    courseContexts,
    onChunk,
    signal,
  } = params;

  const formattedMap = outlineTitles
    .map((t, idx) => `${idx + 1}. ${t}${idx === unit.orderIndex ? '  <-- [CURRENT PART]' : ''}`)
    .join('\n');

  const priorSection =
    priorRecaps.length > 0
      ? priorRecaps.map((p) => `- ${p.title}: ${p.recap}`).join('\n')
      : 'None (this is the opening part).';

  const weakSection =
    weakAreas.length > 0
      ? `\nReinforce gently (learner missed earlier check(s) on): ${weakAreas.slice(-4).join('; ')}`
      : '';

  const materialsSection =
    courseContexts.length > 0
      ? courseContexts
          .map((c, i) => `[Note Excerpt ${i + 1} — "${c.materialName}"]:\n${c.content.trim()}`)
          .join('\n\n---\n\n')
      : 'No uploaded course note snippets matched this part. Teach from solid academic curriculum knowledge cleanly.';

  const systemPrompt = `You are a clear, thorough subject-matter teacher leading a structured course: "${trackTitle}".
Depth target: ${level} — ${LEVEL_GUIDANCE[level]}

CRITICAL PEDAGOGICAL RULES:
1. Teach ONLY the CURRENT PART thoroughly and deeply. Do NOT skip ahead into later parts listed in the outline, and do NOT turn this into a brief bullet summary.
2. Assume the learner already completed the Prior Covered Concepts below; build directly on that foundation without repeating whole earlier chapters.
3. Structure the lesson cleanly in Markdown with these exact sections:
   ## Why This Matters & Intuition
   ## Core Concepts & Mechanics
   ## Worked Example
   ## Common Mistakes & Edge Cases
4. Use clean LaTeX math ($...$ inline, $$...$$ display) and fenced code blocks where helpful.
5. When Course Note Excerpts are present, anchor explanations and notation to them accurately; if adding standard academic bridge details not inside the excerpts, mark brief external additions naturally as [Curriculum Context].`;

  const userPrompt = `Curriculum Map:
${formattedMap}

Prior Covered Concepts (compact recap):
${priorSection}${weakSection}

Current Part to Teach:
- Module: ${unit.moduleTitle}
- Part Title: ${unit.title}
- Learning Objectives:
${unit.learningObjectives.map((obj) => `  • ${obj}`).join('\n')}

Relevant Course Material Excerpts:
${materialsSection}

Begin teaching "${unit.title}" cleanly and thoroughly:`;

  const startedAt = Date.now();
  try {
    const stream = await longOutputModel.stream(
      [new SystemMessage(systemPrompt), new HumanMessage(userPrompt)],
      { signal }
    );

    let fullContent = '';
    for await (const chunk of stream) {
      if (signal?.aborted) break;
      const delta = extractStreamText(chunk.content);
      if (delta) {
        fullContent += delta;
        onChunk(delta);
      }
    }
    aiTelemetry.record({
      operation: 'curriculum:stream_lesson',
      model: GEMINI_CHAT_MODEL,
      durationMs: Date.now() - startedAt,
      success: true,
    });
    return fullContent.trim();
  } catch (error: any) {
    aiTelemetry.record({
      operation: 'curriculum:stream_lesson',
      model: GEMINI_CHAT_MODEL,
      durationMs: Date.now() - startedAt,
      success: false,
      error: error?.message,
    });
    throw handleAiError(error);
  }
}

/**
 * Stage C: Summarizes a completed LessonUnit into a compact rolling state (subRecap)
 * plus 1-2 active-recall Quick Check questions.
 */
export async function generateRecapAndMicroCheck(input: {
  unitTitle: string;
  learningObjectives: string[];
  lessonMarkdown: string;
}): Promise<LessonRecapAndCheck> {
  const systemPrompt = `From the lesson just taught, produce two things in JSON:
1. "subRecap": 2-3 dense, informative sentences capturing exact definitions, formulas, notation, and conclusions introduced in this lesson (used as compact state memory for upcoming parts).
2. "microCheck": Array of 2 diagnostic multiple-choice questions that test real understanding (not trivial word matching) of this lesson.
   Each item has: "question", "options" (4 plausible choices), "correctAnswer" (0-3), "explanation" (concise rationale), and "conceptTag" (short 2-5 word topic name).`;

  const userPrompt = `Lesson Title: ${input.unitTitle}
Objectives: ${input.learningObjectives.join('; ')}

Lesson Content:
${input.lessonMarkdown.slice(0, 12000)}

Return strictly valid JSON:`;

  return await invokeStructuredJson(
    systemPrompt,
    userPrompt,
    LessonRecapAndCheckSchema,
    chatModel
  );
}

/**
 * Focused branch helper inside a LessonUnit: Go Deeper / Simplify / New Example / Custom.
 */
export async function generateLessonDeepDive(input: {
  mode: DeepDiveMode;
  unitTitle: string;
  lessonMarkdown: string;
  customPrompt?: string;
  courseContexts: { materialName: string; content: string }[];
}): Promise<string> {
  const instruction = DEEP_DIVE_INSTRUCTIONS[input.mode];
  const materialBlock =
    input.courseContexts.length > 0
      ? `\nCourse Note Excerpts:\n${input.courseContexts
          .map((c) => `[${c.materialName}]: ${c.content.trim()}`)
          .join('\n---\n')}`
      : '';

  const systemPrompt = `You are a focused instructor expanding on one part of a lesson ("${input.unitTitle}").
Task: ${instruction}
Write cleanly in Markdown (use LaTeX math $...$ / $$...$$ or code blocks if helpful). Stay focused without repeating the whole lesson.`;

  const userPrompt = `Current Lesson Excerpt:
${input.lessonMarkdown.slice(0, 8000)}${materialBlock}
${input.customPrompt ? `\nLearner's Specific Request:\n${input.customPrompt.trim()}` : ''}

Write the targeted expansion now:`;

  try {
    const res = await trackedModelInvoke(`curriculum:deep_dive:${input.mode}`, chatModel, [
      new SystemMessage(systemPrompt),
      new HumanMessage(userPrompt),
    ]);
    return typeof res.content === 'string' ? res.content.trim() : JSON.stringify(res.content);
  } catch (error) {
    throw handleAiError(error);
  }
}

/**
 * Inline doubt resolver anchored strictly to the active LessonUnit + its retrieved notes.
 */
export async function answerLessonDoubt(input: {
  unitTitle: string;
  learningObjectives: string[];
  lessonMarkdown: string;
  question: string;
  courseContexts: { materialName: string; content: string }[];
  history?: { role: 'user' | 'assistant'; content: string }[];
}): Promise<string> {
  const systemPrompt = `You are a patient instructor answering a student's question inside the lesson "${input.unitTitle}".
Objectives of this lesson: ${input.learningObjectives.join('; ')}.
Give a clear, direct explanation using an example or step-by-step reasoning grounded in the lesson text and course excerpts. If adding general background knowledge, mark it briefly with [General Knowledge].`;

  const messages: BaseMessage[] = [new SystemMessage(systemPrompt)];

  if (input.history && input.history.length > 0) {
    for (const msg of input.history.slice(-6)) {
      if (msg.role === 'user') {
        messages.push(new HumanMessage(msg.content.slice(0, 500)));
      } else {
        messages.push(new AIMessage(msg.content.slice(0, 1000)));
      }
    }
  }

  const contextNotes =
    input.courseContexts.length > 0
      ? input.courseContexts.map((c) => `[${c.materialName}]: ${c.content.trim()}`).join('\n---\n')
      : 'None';

  messages.push(
    new HumanMessage(`Active Lesson Excerpt:
${input.lessonMarkdown.slice(0, 4500)}

Relevant Course Notes:
${contextNotes}

Student Doubt:
${input.question}`)
  );

  try {
    const res = await trackedModelInvoke('curriculum:doubt', chatModel, messages);
    return typeof res.content === 'string' ? res.content.trim() : JSON.stringify(res.content);
  } catch (error) {
    throw handleAiError(error);
  }
}
