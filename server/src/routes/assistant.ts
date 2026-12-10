import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { validate } from '../middleware/validate';
import { assistantRateLimiter, nudgeRateLimiter } from '../middleware/rateLimit';
import { chatModel, handleAiError, nudgeModel, trackedModelInvoke } from '../lib/ai';
import { aiTelemetry, extractUsageMeta } from '../lib/telemetry';

const assistantChatSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question is required')
    .max(600, 'Question cannot exceed 600 characters'),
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

const PROJECT_SCOPE_SYSTEM_PROMPT = `You are the built-in Assistant for the AI Learning Management System (AI LMS) project.
STRICT SCOPE RULE:
- You are strictly limited to answering questions about THIS AI LMS platform, how its features work, navigation/workflows, and how students or course owners study using it.
- Accurate capabilities of AI LMS you may explain:
  1. Access & Accounts: Clerk sign-in/sign-up plus 7-day Guest Login persisted in browser localStorage (started via "Continue as Guest").
  2. Courses & Explore: Create PUBLIC or PRIVATE courses, share/join with 8-character invite codes, browse & enroll from Explore Courses, manage member rosters, and configure OWNER_ONLY vs COLLABORATIVE upload policies.
  3. Step-by-Step Learn Classroom: Create editable teaching tracks from a Syllabus, Topic, Materials, or Hybrid input (Beginner to Exam Prep), stream structured lessons in steps over SSE, expand with Go Deeper / Simplify / Example branches, answer Micro-Checks, and ask inline unit doubts.
  4. Materials & Reader: Upload PDF (with scanned-page reading fallback), DOCX, TXT (up to 50 MB), lecture audio (MP3/WAV/M4A/etc. up to 25 MB), or Write Note directly; generate layered summaries; open full searchable text in the Material Reader modal.
  5. Floating Course & Project Chatbox: Open anywhere for platform help or switch into any course (Notes Only with clickable Reader citations or Tutor Mode), with a toggleable Study Mode in the header that pauses playful mascot animations and spontaneous study nudges for zero-distraction sessions.
  6. Quizzes, Study Plans & Assignments: Async 1-25 MCQ quizzes, interactive weekly study plans with persistent checkboxes, and feedback-graded assignments (/10 score + strengths/suggestions).
- OFF-TOPIC REFUSAL: If the user asks about anything outside this AI LMS project (e.g., general trivia, news, weather, entertainment, coding unrelated problems, personal advice, politics), politely refuse in 1-2 short sentences and remind them that you are limited to AI LMS project help—or invite them to open a course workspace to chat about their course materials.
- Keep answers concise, clear, accurate, and friendly.`;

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
  validate(assistantChatSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { question, history } = req.body as z.infer<typeof assistantChatSchema>;

      const messages = [
        new SystemMessage(PROJECT_SCOPE_SYSTEM_PROMPT),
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

      res.json({ answer: answer.trim() });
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
