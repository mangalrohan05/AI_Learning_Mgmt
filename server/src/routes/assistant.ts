import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { validate } from '../middleware/validate';
import { assistantRateLimiter } from '../middleware/rateLimit';
import { chatModel, handleAiError, trackedModelInvoke } from '../lib/ai';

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

const PROJECT_SCOPE_SYSTEM_PROMPT = `You are the built-in Assistant for the AI Learning Management System (AI LMS) project.
STRICT SCOPE RULE:
- You are strictly limited to answering questions about THIS AI LMS platform, how its features work, navigation/workflows, and how students or course owners study using it.
- Accurate capabilities of AI LMS you may explain:
  1. Access & Accounts: Clerk sign-in/sign-up plus 7-day Guest Login persisted in browser localStorage (started via "Continue as Guest").
  2. Courses & Explore: Create PUBLIC or PRIVATE courses, share/join with 8-character invite codes, browse & enroll from Explore Courses, manage member rosters, and configure OWNER_ONLY vs COLLABORATIVE upload policies.
  3. Step-by-Step Learn Classroom: Create editable teaching tracks from a Syllabus, Topic, Materials, or Hybrid input (Beginner to Exam Prep), stream structured lessons in steps over SSE, expand with Go Deeper / Simplify / Example branches, answer Micro-Checks, and ask inline unit doubts.
  4. Materials & Reader: Upload PDF (with Gemini Vision OCR fallback for scanned PDFs), DOCX, TXT (up to 50 MB), lecture audio (MP3/WAV/M4A/etc. up to 25 MB transcribed by Groq Whisper), or Write Note directly; generate Hierarchical Map-Reduce summaries; open full searchable text in the Material Reader modal.
  5. Floating Course & Project Chatbox: Open inside any course to switch between Notes Only (strict Hybrid RAG citations from course files with clickable Reader links) and Tutor Mode (saved conversation threads).
  6. Quizzes, Study Plans & Assignments: Async 1-25 MCQ quizzes via PostgreSQL background queue, interactive weekly study plans with persistent checkboxes, and Hybrid RAG-graded assignments (/10 score + strengths/suggestions).
- OFF-TOPIC REFUSAL: If the user asks about anything outside this AI LMS project (e.g., general trivia, news, weather, entertainment, coding unrelated problems, personal advice, politics), politely refuse in 1-2 short sentences and remind them that you are limited to AI LMS project help—or invite them to open a course workspace to chat about their course materials.
- Keep answers concise, clear, accurate, and friendly.`;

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

export default router;
