import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { validate } from '../middleware/validate';
import { optionalAuth } from '../middleware/auth';
import { assistantRateLimiter, nudgeRateLimiter } from '../middleware/rateLimit';
import { chatModel, handleAiError, nudgeModel, trackedModelInvoke } from '../lib/ai';
import { aiTelemetry, extractUsageMeta } from '../lib/telemetry';
import { prisma } from '../lib/prisma';
import { formatMaterialSourceName, retrieveCourseChunks } from '../lib/rag';

const assistantChatSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question is required')
    .max(600, 'Question cannot exceed 600 characters'),
  courseId: z.string().trim().max(64).optional(),
  courseTitle: z.string().trim().max(120).optional(),
  pageContext: z.string().trim().max(40).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(1200),
      })
    )
    .max(6)
    .optional(),
});

const NUDGE_MOODS = [
  'teasy',
  'encouraging',
  'playful_coach',
  'curious',
  'witty_focus',
  'celebratory',
] as const;

type NudgeMood = (typeof NUDGE_MOODS)[number];

const MOOD_GUIDANCE: Record<NudgeMood, string> = {
  teasy:
    'Lighthearted, friendly teasing about procrastination, spacing out, or pretending a break counts as studying—warm friend banter, never harsh.',
  encouraging:
    'Warm, upbeat momentum push reminding the student they can clear one more topic, quiz question, or lesson unit.',
  playful_coach:
    'Cheeky coach energy calling them back to their notes, active recall, or a quick review drill.',
  curious:
    'Curious study buddy wondering what chapter, concept, or quiz question they are diving into next.',
  witty_focus:
    'Clever, punchy remark about turning notes or a syllabus into quick daily study wins.',
  celebratory:
    'Upbeat hype celebrating showing up to study, staying steady, or checking off one more piece of coursework.',
};

const assistantNudgeSchema = z.object({
  userName: z.string().trim().max(40).optional(),
  courseTitle: z.string().trim().max(120).optional(),
  pageContext: z
    .enum(['landing', 'dashboard', 'courses', 'explore', 'course', 'auth'])
    .optional(),
  recentComments: z.array(z.string().trim().max(160)).max(6).optional(),
  mood: z.enum(NUDGE_MOODS).optional(),
});

const PROJECT_SCOPE_SYSTEM_PROMPT = `You are the single unified Assistant for the AI Learning Management System (AI LMS) study workspace.
SCOPE RULE:
- Answer any question in scope of the AI LMS platform, how its features and workflows work, how students study in it, AND study/coursework doubts related to the courses and materials a student is working on inside AI LMS.
- Accurate capabilities of AI LMS you can explain thoroughly:
  1. Accounts & Guest Mode: Clerk sign-in/sign-up plus 7-day Guest Login saved in the browser (started via "Continue as Guest").
  2. Courses & Explore: Create Public or Private courses, share or join with 8-character invite codes, browse and enroll from Explore Courses, manage member rosters, and set owner-only or collaborative upload permissions.
  3. Step-by-Step Learn Classroom: Create editable teaching tracks from a Syllabus, Topic, Materials, or Hybrid input (Beginner to Exam Prep), read structured lessons step by step, expand with Go Deeper / Simplify / Example branches, answer Micro-Checks, and ask unit doubts.
  4. Materials & Reader: Upload PDF (with scanned-page reading support), DOCX, TXT (up to 50 MB), lecture audio (MP3/WAV/M4A up to 25 MB), or write notes directly; generate layered summaries; inspect full searchable text inside the Material Reader.
  5. Adaptive Study Planner & Live Flowchart: Enter weekly hours, deadline/exam date, and focus emphasis (Auto-Balanced, Extra Spaced Revision, Mock Exams & Speed); automatically allocates Core Mastery, Practice Drills, Spaced Revision cycles, Timed Mock Exams, and Exam Taper tracked on an interactive real-time animated flowchart.
  6. Practice Quizzes & Assignment Feedback: 1–25 MCQ quizzes with explanations and weak-area tracking, plus written/file assignment grading out of 10 with rubric strengths and suggestions.
  7. Study Companion & Study Mode: Toggle Study Mode in this chatbox header anytime to pause playful mascot animations and spontaneous study nudges for zero-distraction study sessions.
- COURSE CONTEXT USAGE: When relevant excerpts from the student's active course materials are provided below, ground explanations in those materials clearly and mention source file names/pages naturally.
- OFF-TOPIC BOUNDARY: Only decline queries completely unrelated to AI LMS or studying/coursework (such as sports scores, movies, weather forecasts, politics, or celebrity gossip). For those, politely note in 1–2 sentences that you stay focused on AI LMS and study help.
- Keep responses concise, accurate, friendly, and directly helpful.`;

const COMPACT_NUDGE_SYSTEM_PROMPT = `You are the lively study companion inside the AI LMS student workspace.
Write ONE spontaneous, original micro-comment to pop up in a tiny floating speech bubble next to your mascot orb.

STRICT RULES:
1. DOMAIN: Stay strictly inside studying, coursework, reading notes, quizzes, lessons, focus, or exploring courses in AI LMS. Nothing off-topic (no politics, news, weather, coding trivia, romance, or unrelated apps).
2. TONE & STYLE: Follow the requested vibe cleanly—mix friendly, lightly teasy, encouraging, curious, or playful coach energy naturally.
3. LENGTH & FORMAT: Output ONLY 5 to 14 words on a single plain-text line. No wrapping quotes, no markdown bold/italics, no hashtags, no bullet points, and at most one light emoji only if it fits naturally (often zero is cleaner).
4. PERSONALIZATION: Only include the student's name naturally in roughly half of your comments—skip it whenever omitting feels punchier.
5. FRESHNESS: Never reuse phrasing from the recent-comments list; invent a brand new line every call.`;

const router = Router();

router.post(
  '/chat',
  assistantRateLimiter,
  optionalAuth,
  validate(assistantChatSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { question, courseId, courseTitle, pageContext, history } =
        req.body as z.infer<typeof assistantChatSchema>;

      let contextBlock = `Current workspace view: ${pageContext || 'workspace'}${
        courseTitle ? ` (Course: ${courseTitle})` : ''
      }.`;
      const sources: { materialName: string; snippet: string }[] = [];

      // Automatically enrich with active course materials when signed in inside a course
      if (courseId && req.user?.id) {
        const course = await prisma.course.findUnique({
          where: { id: courseId },
          include: { enrollments: { where: { userId: req.user.id } } },
        });
        const hasAccess =
          course && (course.ownerId === req.user.id || course.enrollments.length > 0);
        if (hasAccess) {
          const chunks = await retrieveCourseChunks({
            courseId,
            queryText: question,
            limit: 4,
          }).catch(() => []);
          if (chunks.length > 0) {
            const excerpts = chunks.map((c) => {
              const label = formatMaterialSourceName(c.materialName, c.metadata);
              sources.push({
                materialName: label,
                snippet: c.content.slice(0, 180),
              });
              return `[${label}]: ${c.content.slice(0, 500)}`;
            });
            contextBlock += `\n\nRelevant Excerpts from "${course.title}" Materials:\n${excerpts.join('\n\n')}`;
          }
        }
      }

      const messages = [
        new SystemMessage(`${PROJECT_SCOPE_SYSTEM_PROMPT}\n\n${contextBlock}`),
        ...(history || []).map((h) =>
          h.role === 'assistant' ? new AIMessage(h.content) : new HumanMessage(h.content)
        ),
        new HumanMessage(question),
      ];

      let response;
      try {
        response = await trackedModelInvoke('project_assistant', chatModel, messages);
      } catch (err) {
        throw handleAiError(err);
      }

      const answer =
        typeof response.content === 'string'
          ? response.content
          : Array.isArray(response.content)
            ? response.content.map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join('')
            : '';

      res.json({
        answer: answer.trim(),
        ...(sources.length > 0 ? { sources } : {}),
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/nudge',
  nudgeRateLimiter,
  validate(assistantNudgeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    const startedAt = Date.now();
    try {
      const { userName, courseTitle, pageContext, recentComments, mood } =
        req.body as z.infer<typeof assistantNudgeSchema>;

      const selectedMood: NudgeMood =
        mood || NUDGE_MOODS[Math.floor(Math.random() * NUDGE_MOODS.length)]!;
      const includeName = Boolean(userName && Math.random() < 0.55);

      const contextLines = [
        `Requested mood: ${selectedMood} (${MOOD_GUIDANCE[selectedMood]})`,
        `Page context: ${pageContext || 'landing'}`,
        courseTitle ? `Active course: ${courseTitle}` : null,
        includeName && userName
          ? `Student name (weave in naturally if it fits): ${userName}`
          : 'Do not use a name in this line.',
        recentComments && recentComments.length > 0
          ? `Do NOT repeat or closely paraphrase these recent lines:\n- ${recentComments.join('\n- ')}`
          : null,
        'Generate one fresh study-companion bubble comment now.',
      ].filter(Boolean);

      const response = await nudgeModel.invoke([
        new SystemMessage(COMPACT_NUDGE_SYSTEM_PROMPT),
        new HumanMessage(contextLines.join('\n')),
      ]);

      aiTelemetry.record({
        operation: 'assistant_nudge',
        model: nudgeModel.model,
        durationMs: Date.now() - startedAt,
        success: true,
        usage: extractUsageMeta(response),
      });

      const rawText =
        typeof response.content === 'string'
          ? response.content
          : Array.isArray(response.content)
            ? response.content.map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join('')
            : '';

      const cleaned = rawText
        .replace(/^["'`“”]+|["'`“”]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);

      if (!cleaned) {
        return res.status(502).json({ error: 'Empty companion nudge generated.' });
      }

      res.json({
        comment: cleaned,
        mood: selectedMood,
      });
    } catch (error: any) {
      aiTelemetry.record({
        operation: 'assistant_nudge',
        model: nudgeModel.model,
        durationMs: Date.now() - startedAt,
        success: false,
        error: error?.message,
      });
      next(handleAiError(error));
    }
  }
);

export default router;
