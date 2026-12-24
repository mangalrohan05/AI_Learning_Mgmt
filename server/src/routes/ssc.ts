import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { sscController } from '../controllers/sscController';

const router = Router();

const attemptParamSchema = z.object({
  attemptId: z.string().min(1, 'Attempt ID is required'),
});

const bankQuerySchema = z.object({
  section: z
    .enum(['ALL', 'REASONING', 'GENERAL_AWARENESS', 'QUANT', 'ENGLISH', 'COMPUTER'])
    .optional(),
  tier: z.enum(['ALL', 'TIER_1', 'TIER_2']).optional(),
  englishFocus: z.enum(['ALL', 'STANDALONE_ONLY', 'PASSAGE_ONLY']).optional(),
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

const startAttemptSchema = z.object({
  tier: z.enum(['TIER_1', 'TIER_2']),
  mode: z.enum(['RANDOM_FULL', 'SECTIONAL', 'DEST_TYPING']).optional(),
  targetSection: z
    .enum(['REASONING', 'GENERAL_AWARENESS', 'QUANT', 'ENGLISH', 'COMPUTER'])
    .optional(),
  englishFocus: z.enum(['MIXED', 'STANDALONE_ONLY', 'PASSAGE_ONLY']).optional(),
  unseenFirst: z.boolean().optional(),
  resumeExisting: z.boolean().optional(),
});

const saveAnswerSchema = z.object({
  questionId: z.string().min(1).optional(),
  selectedIdx: z.number().int().min(0).max(3).nullable().optional(),
  state: z
    .enum(['not_visited', 'not_answered', 'answered', 'marked', 'answered_marked'])
    .optional(),
  timeSpentSec: z.number().int().min(0).max(14400).optional(),
  typedText: z.string().max(15000).optional(),
  elapsedSeconds: z.number().int().min(0).max(3600).optional(),
});

const violationSchema = z.object({
  type: z
    .enum([
      'TAB_SWITCH',
      'WINDOW_BLUR',
      'FULLSCREEN_EXIT',
      'COPY_PASTE_ATTEMPT',
      'DEVTOOLS_SHORTCUT',
    ])
    .default('TAB_SWITCH'),
});

const submitAttemptSchema = z.object({
  reason: z.enum(['COMPLETED', 'TIME_UP', 'AUTO_SUBMITTED_CHEAT']).optional(),
  responses: z.record(z.any()).optional(),
});

const exportFormatQuerySchema = z.object({
  format: z.enum(['md', 'txt', 'csv', 'html', 'json']).default('md'),
});

const shareMaterialSchema = z.object({
  courseId: z.string().min(1).optional(),
  createCourseTitle: z.string().trim().min(1).max(100).optional(),
  scope: z.enum(['ALL', 'WRONG_AND_SKIPPED']).default('WRONG_AND_SKIPPED'),
  title: z.string().trim().min(1).max(115).optional(),
});

router.use(requireAuth);

router.get('/dashboard', sscController.getDashboard);
router.get('/pool/stats', sscController.getPoolStats);
router.get('/bank/questions', validate(bankQuerySchema, 'query'), sscController.getBankQuestions);
router.get('/cutoffs', sscController.getCutoffs);
router.post('/cutoffs/refresh', sscController.refreshCutoffs);

router.post('/attempts/start', validate(startAttemptSchema), sscController.startAttempt);
router.get('/attempts/:attemptId', validate(attemptParamSchema, 'params'), sscController.getAttempt);
router.put(
  '/attempts/:attemptId/answer',
  validate(attemptParamSchema, 'params'),
  validate(saveAnswerSchema),
  sscController.saveAnswer
);
router.post(
  '/attempts/:attemptId/advance-section',
  validate(attemptParamSchema, 'params'),
  sscController.advanceSection
);
router.post(
  '/attempts/:attemptId/violation',
  validate(attemptParamSchema, 'params'),
  validate(violationSchema),
  sscController.recordViolation
);
router.post(
  '/attempts/:attemptId/submit',
  validate(attemptParamSchema, 'params'),
  validate(submitAttemptSchema),
  sscController.submitAttempt
);
router.get(
  '/attempts/:attemptId/review',
  validate(attemptParamSchema, 'params'),
  sscController.getReview
);
router.get(
  '/attempts/:attemptId/export',
  validate(attemptParamSchema, 'params'),
  validate(exportFormatQuerySchema, 'query'),
  sscController.exportAttempt
);
router.post(
  '/attempts/:attemptId/share-material',
  validate(attemptParamSchema, 'params'),
  validate(shareMaterialSchema),
  sscController.shareToMaterial
);

export default router;
