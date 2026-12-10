import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { HumanMessage, SystemMessage, AIMessage, BaseMessage } from '@langchain/core/messages';
import { z } from 'zod';
import { env } from '../config/env';
import { aiTelemetry, extractUsageMeta } from './telemetry';

export const GEMINI_CHAT_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-001';

// Hardcoded Google Gemini configuration
export const chatModel = new ChatGoogleGenerativeAI({
  model: GEMINI_CHAT_MODEL,
  apiKey: env.GEMINI_API_KEY,
  temperature: 0.2,
  maxOutputTokens: 2048,
  maxRetries: 1,
});

export const longOutputModel = new ChatGoogleGenerativeAI({
  model: GEMINI_CHAT_MODEL,
  apiKey: env.GEMINI_API_KEY,
  temperature: 0.2,
  maxOutputTokens: 4096,
  maxRetries: 1,
});

export const nudgeModel = new ChatGoogleGenerativeAI({
  model: GEMINI_CHAT_MODEL,
  apiKey: env.GEMINI_API_KEY,
  temperature: 1.0,
  maxOutputTokens: 100,
  maxRetries: 0,
});

export const embeddingsModel = new GoogleGenerativeAIEmbeddings({
  model: GEMINI_EMBEDDING_MODEL,
  apiKey: env.GEMINI_API_KEY,
  outputDimensionality: 768,
  maxRetries: 1,
});

export async function trackedModelInvoke(
  operation: string,
  model: ChatGoogleGenerativeAI,
  messages: BaseMessage[]
) {
  const startedAt = Date.now();
  try {
    const res = await withAiRetry(() => model.invoke(messages));
    aiTelemetry.record({
      operation,
      model: model.model,
      durationMs: Date.now() - startedAt,
      success: true,
      usage: extractUsageMeta(res),
    });
    return res;
  } catch (err: any) {
    aiTelemetry.record({
      operation,
      model: model.model,
      durationMs: Date.now() - startedAt,
      success: false,
      error: err?.message,
    });
    throw err;
  }
}

function isTransientAiError(error: any): boolean {
  const message = String(error?.message || '').toLowerCase();
  return (
    message.includes('429') ||
    message.includes('resource_exhausted') ||
    message.includes('quota exceeded') ||
    message.includes('rate limit') ||
    message.includes('503') ||
    message.includes('service unavailable') ||
    message.includes('unavailable') ||
    message.includes('high demand') ||
    message.includes('overloaded')
  );
}

/**
 * Normalizes error messages from Gemini API to provide friendly rate limit feedback
 */
export function handleAiError(error: any): Error {
  const message = String(error?.message || '');
  const lower = message.toLowerCase();
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('rate limit')
  ) {
    return new Error(
      'Rate limit reached right now — please wait a few seconds and try again.'
    );
  }
  if (
    lower.includes('503') ||
    lower.includes('service unavailable') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return new Error(
      'The AI service is busy right now — please try again in a few seconds.'
    );
  }
  return new Error(message || "Couldn't reach the AI service right now. Please try again.");
}

/**
 * Executes an async AI operation with exponential backoff on transient 429/503 responses.
 */
export async function withAiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: any;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      if (attempt < maxRetries && isTransientAiError(err)) {
        const delayMs = 1500 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Extracts readable text from a scanned/image-based PDF via Gemini multimodal vision.
 */
export async function extractTextFromScannedPdf(buffer: Buffer): Promise<string> {
  const MAX_MULTIMODAL_BYTES = 20 * 1024 * 1024;
  if (buffer.length > MAX_MULTIMODAL_BYTES) {
    throw new Error('Scanned PDF exceeds 20MB OCR limit.');
  }

  try {
    const base64Pdf = buffer.toString('base64');
    const response = await trackedModelInvoke('ocr:scanned_pdf', longOutputModel, [
      new SystemMessage(
        'Extract all readable instructional text, headings, equations (in LaTeX), tables, and slide notes accurately from the attached PDF document. Do not invent content not visible in the document. Separate pages clearly with "--- Page N ---".'
      ),
      new HumanMessage({
        content: [
          {
            type: 'application/pdf',
            data: base64Pdf,
          } as any,
          {
            type: 'text',
            text: 'Extract all text content cleanly from this PDF.',
          },
        ],
      }),
    ]);

    return typeof response.content === 'string'
      ? response.content.trim()
      : JSON.stringify(response.content);
  } catch (error) {
    throw handleAiError(error);
  }
}

/**
 * Helper to invoke Gemini using native Structured Outputs (withStructuredOutput)
 * and fallback JSON parsing with Zod validation.
 */
export async function invokeStructuredJson<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  model: ChatGoogleGenerativeAI = chatModel,
  schemaName = 'StructuredResponse'
): Promise<T> {
  const parseJson = (text: string) => {
    const cleaned = text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/, '')
      .replace(/```\s*$/, '')
      .trim();
    return JSON.parse(cleaned);
  };

  // Primary path: Gemini native responseSchema structured output
  const startedAt = Date.now();
  try {
    const structuredModel = model.withStructuredOutput(schema as any, {
      name: schemaName,
    });
    const res = await withAiRetry(() =>
      structuredModel.invoke([
        new SystemMessage(systemPrompt),
        new HumanMessage(userPrompt),
      ])
    );
    const parsed = schema.parse(res);
    aiTelemetry.record({
      operation: `structured:${schemaName}`,
      model: model.model,
      durationMs: Date.now() - startedAt,
      success: true,
    });
    return parsed;
  } catch {
    // Fallback path: direct JSON instruction + 1 correction retry
  }

  try {
    const res1 = await trackedModelInvoke(`structured_fallback:${schemaName}`, model, [
      new SystemMessage(
        `${systemPrompt}\nIMPORTANT: Respond strictly with valid JSON conforming to the schema. Do not include markdown codeblocks, backticks, or preamble.`
      ),
      new HumanMessage(userPrompt),
    ]);
    const raw1 = typeof res1.content === 'string' ? res1.content : JSON.stringify(res1.content);
    return schema.parse(parseJson(raw1));
  } catch {
    try {
      const res2 = await trackedModelInvoke(`structured_retry:${schemaName}`, model, [
        new SystemMessage(
          `${systemPrompt}\nYour previous response was not valid JSON. You MUST return strictly valid raw JSON conforming to the schema. No markdown formatting.`
        ),
        new HumanMessage(userPrompt),
      ]);
      const raw2 = typeof res2.content === 'string' ? res2.content : JSON.stringify(res2.content);
      return schema.parse(parseJson(raw2));
    } catch (err2) {
      throw handleAiError(err2);
    }
  }
}

/**
 * Generate embedding vector (768 dimensions) for a single query text
 */
export async function embedQuery(text: string): Promise<number[]> {
  try {
    return await withAiRetry(() => embeddingsModel.embedQuery(text));
  } catch (error) {
    throw handleAiError(error);
  }
}

/**
 * Generate embeddings for multiple document chunks (batched for reliability)
 */
export async function embedDocuments(texts: string[]): Promise<number[][]> {
  try {
    const batchSize = 20;
    const results: number[][] = [];
    for (let i = 0; i < texts.length; i += batchSize) {
      if (i > 0) {
        await new Promise((r) => setTimeout(r, 900));
      }
      const batch = texts.slice(i, i + batchSize);
      const batchEmbeddings = await withAiRetry(() => embeddingsModel.embedDocuments(batch));
      results.push(...batchEmbeddings);
    }
    return results;
  } catch (error) {
    throw handleAiError(error);
  }
}

/**
 * Answers a question strictly based on retrieved context snippets (Notes Only mode)
 */
export async function answerWithContext(
  question: string,
  contexts: { materialName: string; content: string }[],
  history?: { role: 'user' | 'assistant'; content: string }[]
): Promise<string> {
  if (contexts.length === 0) {
    return "I couldn't find anything about that in your uploaded course materials.";
  }

  const formattedContexts = contexts
    .map(
      (c, i) =>
        `[Source ${i + 1} - "${c.materialName}"]:\n${c.content.trim()}`
    )
    .join('\n\n---\n\n');

  const systemPrompt = `You are a teaching assistant for this course.
Answer the student's question using ONLY the facts directly stated in the provided excerpts.
If the excerpts don't cover the answer, reply directly:
"I couldn't find an answer to that in the provided course materials."
Do NOT guess or add external knowledge. Keep your tone natural, direct, and concise.`;

  const messages: BaseMessage[] = [new SystemMessage(systemPrompt)];
  if (history && history.length > 0) {
    for (const msg of history.slice(-4)) {
      if (msg.role === 'user') {
        messages.push(new HumanMessage(msg.content.slice(0, 400)));
      } else {
        messages.push(new AIMessage(msg.content.slice(0, 600)));
      }
    }
  }

  messages.push(
    new HumanMessage(`Context from course materials:
${formattedContexts}

Student question:
${question}

Answer:`)
  );

  try {
    const response = await trackedModelInvoke('chat:notes_only', chatModel, messages);
    return typeof response.content === 'string'
      ? response.content
      : JSON.stringify(response.content);
  } catch (error) {
    throw handleAiError(error);
  }
}

/**
 * Patient AI Tutor answering step-by-step with examples and optional chat history.
 * Clearly tags external general knowledge with [General Knowledge].
 */
export async function answerAsTutor(
  question: string,
  contexts: { materialName: string; content: string }[],
  history?: { role: 'user' | 'assistant'; content: string }[]
): Promise<string> {
  const formattedContexts = contexts
    .map(
      (c, i) =>
        `[Course Material ${i + 1} - "${c.materialName}"]:\n${c.content.trim()}`
    )
    .join('\n\n---\n\n');

  const systemPrompt = `You are a patient, helpful tutor for this course.
Guidelines:
1. Explain concepts step by step in plain, clear language.
2. Include a short, concrete example to make the idea stick.
3. Base your explanation on the provided course materials whenever relevant.
4. You may include outside academic facts when needed for clarity, but clearly prefix them with "[General Knowledge]".
5. Write naturally like a human tutor — direct, clear, and without empty filler praise.`;

  const messages: BaseMessage[] = [new SystemMessage(systemPrompt)];

  if (history && history.length > 0) {
    const recentHistory = history.slice(-6);
    for (const msg of recentHistory) {
      if (msg.role === 'user') {
        messages.push(new HumanMessage(msg.content.slice(0, 500)));
      } else {
        messages.push(new AIMessage(msg.content.slice(0, 1000)));
      }
    }
  }

  const currentPrompt = `Relevant Course Materials:
${formattedContexts || 'No specific course material snippets found.'}

Student's Question:
${question}

Tutor Explanation:`;

  messages.push(new HumanMessage(currentPrompt));

  try {
    const response = await trackedModelInvoke('chat:tutor', chatModel, messages);
    return typeof response.content === 'string'
      ? response.content
      : JSON.stringify(response.content);
  } catch (error) {
    throw handleAiError(error);
  }
}

/**
 * Single-pass structured summary (for concise/short documents).
 */
export async function summarizeText(content: string): Promise<string> {
  const systemPrompt = `Create thorough, well-organized study notes from the provided course material using clean Markdown.
Structure your summary into clear sections:
## Overview
Briefly explain the main topic and scope of this material.

## Core Concepts & Details
Break down each major topic, mechanism, formula, or argument in detail with clear bullet points or subheadings so a student can actually study from this without losing important context. Use LaTeX math ($...$ / $$...$$) where appropriate.

## Key Terms & Definitions
Define important terminology, algorithms, or theorems mentioned.

## Key Takeaways
List the most important points worth remembering for exams or assignments.

Write clearly and cover all major sections present in the text — do not reduce a multi-section document to a tiny blurb.`;

  try {
    const response = await trackedModelInvoke('summarize:reduce', longOutputModel, [
      new SystemMessage(systemPrompt),
      new HumanMessage(`Material text to summarize:\n\n${content}`),
    ]);

    return typeof response.content === 'string'
      ? response.content
      : JSON.stringify(response.content);
  } catch (error) {
    throw handleAiError(error);
  }
}

/**
 * Hierarchical Map-Reduce summarization for multi-section/long documents.
 * Uses direct summary when total length <= 22,000 chars, or summarizes sequential
 * section windows and synthesizes them so middle sections aren't silently lost.
 */
export async function summarizeDocumentChunks(chunks: string[]): Promise<string> {
  const fullText = chunks.join('\n\n');
  if (fullText.length <= 22000) {
    return summarizeText(fullText);
  }

  // Partition chunks into sequential windows up to ~15,000 chars each (cap at 10 windows)
  const windows: string[] = [];
  let current = '';
  for (const ch of chunks) {
    if (current.length + ch.length + 2 > 15000 && current.length > 0) {
      windows.push(current);
      current = ch;
    } else {
      current = current ? `${current}\n\n${ch}` : ch;
    }
  }
  if (current) windows.push(current);

  // Evenly select up to 10 windows if extraordinarily huge textbook (>150k chars)
  let selectedWindows = windows;
  if (windows.length > 10) {
    selectedWindows = [];
    const step = (windows.length - 1) / 9;
    for (let i = 0; i < 10; i++) {
      selectedWindows.push(windows[Math.round(i * step)]!);
    }
  }

  // Map phase: extract structured section notes cleanly in batches of 2
  const sectionNotes: string[] = [];
  for (let i = 0; i < selectedWindows.length; i += 2) {
    const batch = selectedWindows.slice(i, i + 2);
    const results = await Promise.all(
      batch.map((sectionText, offset) => {
        const partNum = i + offset + 1;
        return withAiRetry(() =>
          chatModel.invoke([
            new SystemMessage(
              `Extract dense, accurate study notes from Section ${partNum} of ${selectedWindows.length}. Preserve key definitions, mechanisms, formulas (in LaTeX), algorithms, examples, and conclusions in concise bullet points.`
            ),
            new HumanMessage(sectionText),
          ])
        ).then((res) =>
          `### Part ${partNum}\n${
            typeof res.content === 'string' ? res.content : JSON.stringify(res.content)
          }`
        );
      })
    );
    sectionNotes.push(...results);
  }

  // Reduce phase: synthesize section notes into unified comprehensive Markdown guide
  return summarizeText(sectionNotes.join('\n\n'));
}

// ── Phase 3 Schemas & AI Functions ────────────────────────────

export const QuizQuestionSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.string()).length(4),
  correctAnswer: z.number().int().min(0).max(3),
  explanation: z.string().min(1),
});

export const QuizQuestionsArraySchema = z.array(QuizQuestionSchema).min(1);
const QuizQuestionsWrapperSchema = z.object({
  questions: QuizQuestionsArraySchema,
});
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

/**
 * Generates multiple choice quiz questions from course material chunks (supports 1 to 25)
 */
export async function generateQuizQuestions(
  contexts: string[],
  numQuestions: number,
  options?: { difficulty?: 'easy' | 'medium' | 'hard'; topic?: string }
): Promise<QuizQuestion[]> {
  const clampedNum = Math.min(Math.max(numQuestions, 1), 25);
  const combinedContext = contexts.join('\n\n---\n\n').slice(0, 24000);

  const difficultyNote = options?.difficulty
    ? `Target difficulty: ${options.difficulty}.`
    : 'Include a balanced mix of recall and applied conceptual questions.';
  const topicNote = options?.topic?.trim()
    ? `Prioritize concepts related to: "${options.topic.trim()}".`
    : 'Spread questions across all sections of the material.';

  const makeBatch = async (count: number, excludeQuestions: string[]) => {
    const avoidClause =
      excludeQuestions.length > 0
        ? `\nDo NOT repeat or rephrase any of these already-generated questions:\n${excludeQuestions.map((q) => `- ${q}`).join('\n')}`
        : '';

    const systemPrompt = `You are an academic assessment expert.
Generate exactly ${count} unique multiple-choice questions based on the provided course material.
${difficultyNote}
${topicNote}${avoidClause}
Each question must have:
- "question": string, unambiguous and focused on important concepts.
- "options": array of exactly 4 strings (plausible options, labeled implicitly 0 to 3).
- "correctAnswer": integer from 0 to 3 pointing to the index of the single correct option.
- "explanation": string, concise rationale for why the answer is correct based on the material.
Output JSON object: { "questions": [ ... ] } containing exactly ${count} question objects.`;

    const userPrompt = `Material content:\n${combinedContext}\n\nGenerate ${count} multiple-choice questions:`;

    const wrapped = await invokeStructuredJson(
      systemPrompt,
      userPrompt,
      QuizQuestionsWrapperSchema,
      longOutputModel,
      'QuizQuestionsPayload'
    );
    return wrapped.questions;
  };

  if (clampedNum <= 13) {
    const batch = await makeBatch(clampedNum, []);
    return batch.slice(0, clampedNum);
  }

  const firstCount = Math.ceil(clampedNum / 2);
  const secondCount = clampedNum - firstCount;
  const firstBatch = await makeBatch(firstCount, []);
  const secondBatch = await makeBatch(
    secondCount,
    firstBatch.map((q) => q.question)
  );

  return [...firstBatch, ...secondBatch].slice(0, clampedNum);
}

export const StudyPlanSchema = z.object({
  title: z.string(),
  overview: z.string(),
  weeklySchedule: z.array(
    z.object({
      id: z.string().optional(),
      period: z.string(),
      phase: z
        .enum(['learn', 'practice', 'revision', 'mock_exam', 'final_review'])
        .optional(),
      topic: z.string(),
      focusSummary: z.string().optional(),
      milestoneTag: z.string().optional(),
      tasks: z.array(z.string()),
      estimatedHours: z.number(),
      dependsOn: z.array(z.string()).optional(),
    })
  ),
  tips: z.array(z.string()),
});
export type StudyPlanData = z.infer<typeof StudyPlanSchema>;

/**
 * Builds a structured multi-phase study plan calibrated to course workload, exam timeline,
 * spaced repetition intervals, and mock-test milestones.
 */
export async function generateStudyPlan(
  materialTopics: string[],
  weakTopics: string[],
  options: {
    hoursPerWeek: number;
    examDate?: string;
    goal?: string;
    blueprint?: import('./studyPlanner').AlgorithmicStudyBlueprint;
    pendingLessonTitles?: string[];
    assignmentGaps?: string[];
    averageQuizScore?: number | null;
  }
): Promise<StudyPlanData> {
  const blueprintText = options.blueprint
    ? [
        `Algorithmic Horizon Profile: ${options.blueprint.horizonProfile} (${options.blueprint.strategyRationale})`,
        `Total Days Remaining: ${options.blueprint.daysRemaining} (~${options.blueprint.totalAvailableHours}h available vs ~${options.blueprint.coreWorkloadHours}h core coursework)`,
        `Pace Mode: ${options.blueprint.pacePreference}`,
        `Planned Stages Blueprint (FOLLOW THIS STAGE COUNT, PHASES, AND HOUR ALLOCATION CLOSELY):`,
        ...options.blueprint.slots.map(
          (slot, i) =>
            `${i + 1}. id="${slot.id}" | period="${slot.period}" | phase="${slot.phase}" | tag="${slot.milestoneTag || slot.phase}" | targetHours=${slot.targetHours} | goal: ${slot.suggestedFocus} | dependsOn=[${slot.dependsOn.join(', ')}]`
        ),
      ].join('\n')
    : 'Build a balanced multi-stage schedule covering learning, spaced revision, practice drills, and mock assessment.';

  const systemPrompt = `You are an expert learning-science strategist creating a structured, realistic, multi-stage study plan for a student.
Output format: JSON object strictly matching:
- "title": string (clear course-specific plan title)
- "overview": string (concise, high-signal explanation of how core study, spaced revision, weak-topic remediation, and timed mock exams fit together over their exact timeline)
- "weeklySchedule": array matching every stage in the Planned Stages Blueprint in order:
    - "id": string (keep the blueprint id, e.g. "stage_1")
    - "period": string (time window, e.g. "Weeks 1–2", "Days 3–4")
    - "phase": one of "learn" | "practice" | "revision" | "mock_exam" | "final_review"
    - "topic": string (specific, motivating stage title grounded in the course topics)
    - "focusSummary": string (short 1-sentence reason why this milestone sits here in the learning flow)
    - "milestoneTag": string (short 1-3 word label like "Spaced Cycle #1" or "Mock Test #1")
    - "tasks": array of 3 to 5 concrete, actionable study tasks tailored to the student's actual materials/weak areas (include specific active-recall methods, practice quiz drills, mock exam timing, or error-log review where appropriate—never vague filler)
    - "estimatedHours": number (aligned to targetHours)
    - "dependsOn": array of stage ids from blueprint
- "tips": array of 3 to 5 actionable study and exam-execution strategies specific to this timeline profile.`;

  const userPrompt = `Student Study Parameters:
- Target Hours per Week: ${options.hoursPerWeek || 6} hours
- Exam Date / Deadline: ${options.examDate || 'Self-paced mastery track'}
- Personal Learning Goal: ${options.goal || 'Master course concepts thoroughly and excel in assessments'}
- Course Materials: ${materialTopics.join(' | ') || 'General course syllabus'}
- Uncompleted Curriculum Lessons: ${options.pendingLessonTitles && options.pendingLessonTitles.length > 0 ? options.pendingLessonTitles.slice(0, 12).join(', ') : 'None tracked yet'}
- Recent Average Quiz Score: ${typeof options.averageQuizScore === 'number' ? `${Math.round(options.averageQuizScore)}%` : 'No quiz attempts yet'}
- Identified Weak Areas (from Quizzes & Micro-Checks): ${weakTopics.length > 0 ? weakTopics.join(', ') : 'None identified yet'}
- Assignment Feedback Gaps: ${options.assignmentGaps && options.assignmentGaps.length > 0 ? options.assignmentGaps.join('; ') : 'None logged yet'}

${blueprintText}

Generate the complete JSON study plan:`;

  return await invokeStructuredJson(
    systemPrompt,
    userPrompt,
    StudyPlanSchema,
    longOutputModel,
    'StudyPlan'
  );
}

export const AssignmentFeedbackSchema = z.object({
  score: z.number().min(0).max(10),
  summary: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  suggestions: z.array(z.string()),
});
export type AssignmentFeedback = z.infer<typeof AssignmentFeedbackSchema>;

/**
 * Evaluates an assignment submission and produces rubric-based feedback and score out of 10
 */
export async function evaluateAssignmentText(
  submissionText: string,
  courseContext: string
): Promise<AssignmentFeedback> {
  const systemPrompt = `You are a professor grading a student assignment.
Review the work fairly against college standards and the course context. Write naturally and specifically, without generic filler.
Provide:
- "score": number from 0 to 10 (decimals like 8.5 allowed)
- "summary": string (clear, concise overall feedback)
- "strengths": array of 2-4 strings (what worked well)
- "weaknesses": array of 1-3 strings (what was missing or unclear)
- "suggestions": array of 2-4 strings (specific ways to improve the work)
Output format: JSON object matching this schema strictly.`;

  const userPrompt = `Course Context:
${courseContext.slice(0, 6000) || 'General college-level coursework'}

Student Assignment Submission:
${submissionText.slice(0, 15000)}

Generate JSON evaluation:`;

  return await invokeStructuredJson(
    systemPrompt,
    userPrompt,
    AssignmentFeedbackSchema,
    chatModel,
    'AssignmentFeedback'
  );
}
