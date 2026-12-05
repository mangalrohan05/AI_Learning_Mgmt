import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { aiRateLimiter } from '../middleware/rateLimit';
import {
  MAX_CHAT_HISTORY_CONTENT_LENGTH,
  MAX_CHAT_QUESTION_LENGTH,
} from '../config/constants';
import { curriculumController } from '../controllers/curriculumController';

const router = Router();
router.use(requireAuth);

const unitIdParamSchema = z.object({
  unitId: z.string().min(1, 'Lesson unit ID is required'),
});

const streamBodySchema = z.object({
  force: z.boolean().optional(),
});

const deepDiveBodySchema = z.object({
  mode: z.enum(['deeper', 'simplify', 'example', 'custom']),
  customPrompt: z.string().trim().max(500).optional(),
});

const completeBodySchema = z.object({
  answers: z
    .array(z.number().int().min(-1))
    .optional(),
});

const doubtBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question is required')
    .max(
      MAX_CHAT_QUESTION_LENGTH,
      `Question cannot exceed ${MAX_CHAT_QUESTION_LENGTH} characters`
    ),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(MAX_CHAT_HISTORY_CONTENT_LENGTH),
      })
    )
    .optional(),
});

// GET /api/curriculum/units/:unitId - Fetch unit metadata, content (if generated), & progress
router.get(
  '/units/:unitId',
  validate(unitIdParamSchema, 'params'),
  curriculumController.getUnit
);

// POST /api/curriculum/units/:unitId/stream - Stream step teaching via SSE
router.post(
  '/units/:unitId/stream',
  aiRateLimiter,
  validate(unitIdParamSchema, 'params'),
  validate(streamBodySchema),
  curriculumController.streamUnit
);

// POST /api/curriculum/units/:unitId/deep-dive - Go Deeper / Simplify / Example / Custom
router.post(
  '/units/:unitId/deep-dive',
  aiRateLimiter,
  validate(unitIdParamSchema, 'params'),
  validate(deepDiveBodySchema),
  curriculumController.addDeepDive
);

// POST /api/curriculum/units/:unitId/complete - Submit quick-check and mark unit completed
router.post(
  '/units/:unitId/complete',
  validate(unitIdParamSchema, 'params'),
  validate(completeBodySchema),
  curriculumController.completeUnit
);

// POST /api/curriculum/units/:unitId/doubt - Ask an inline doubt anchored to this lesson unit
router.post(
  '/units/:unitId/doubt',
  aiRateLimiter,
  validate(unitIdParamSchema, 'params'),
  validate(doubtBodySchema),
  curriculumController.askDoubt
);

export default router;
