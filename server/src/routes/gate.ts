import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { gateController } from '../controllers/gateController';

const router = Router();

const attemptParamSchema = z.object({
  attemptId: z.string().min(1, 'Attempt ID is required'),
});

const dashboardQuerySchema = z.object({
  stream: z.enum(['CSE', 'DA']).optional(),
});

const bankQuerySchema = z.object({
  stream: z.enum(['ALL', 'CSE', 'DA']).optional(),
  subject: z.string().max(120).optional(),
  questionType: z.enum(['ALL', 'MCQ', 'MSQ', 'NAT']).optional(),
  marks: z.union([z.literal('ALL'), z.coerce.number().int().min(1).max(2)]).optional(),
  year: z.union([z.literal('ALL'), z.coerce.number().int().min(1990).max(2030)]).optional(),
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

const startAttemptSchema = z.object({
  stream: z.enum(['CSE', 'DA']),
  mode: z.enum(['FULL_MOCK', 'YEAR_PAPER', 'SUBJECT_DRILL']).optional(),
  targetSubject: z.string().max(120).optional(),
  targetPaperCode: z.string().max(40).optional(),
  questionTypeFilter: z.enum(['ALL', 'MCQ', 'MSQ', 'NAT']).optional(),
  unseenFirst: z.boolean().optional(),
  resumeExisting: z.boolean().optional(),
});

const saveAnswerSchema = z.object({
  questionId: z.string().min(1),
  selectedIndices: z.array(z.number().int().min(0).max(3)).max(4).nullable().optional(),
  natAnswer: z.string().max(40).nullable().optional(),
  state: z
    .enum(['not_visited', 'not_answered', 'answered', 'marked', 'answered_marked'])
    .optional(),
  timeSpentSec: z.number().int().min(0).max(14400).optional(),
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

router.get('/dashboard', validate(dashboardQuerySchema, 'query'), gateController.getDashboard);
router.get('/pool/stats', gateController.getPoolStats);
router.get('/papers', gateController.getYearPapers);
router.get('/bank/questions', validate(bankQuerySchema, 'query'), gateController.getBankQuestions);
router.get('/cutoffs', gateController.getCutoffs);
router.post('/cutoffs/refresh', gateController.refreshCutoffs);

router.post('/attempts/start', validate(startAttemptSchema), gateController.startAttempt);
router.get('/attempts/:attemptId', validate(attemptParamSchema, 'params'), gateController.getAttempt);
router.put(
  '/attempts/:attemptId/answer',
  validate(attemptParamSchema, 'params'),
  validate(saveAnswerSchema),
  gateController.saveAnswer
);
router.post(
  '/attempts/:attemptId/violation',
  validate(attemptParamSchema, 'params'),
  validate(violationSchema),
  gateController.recordViolation
);
router.post(
  '/attempts/:attemptId/submit',
  validate(attemptParamSchema, 'params'),
  validate(submitAttemptSchema),
  gateController.submitAttempt
);
router.get(
  '/attempts/:attemptId/review',
  validate(attemptParamSchema, 'params'),
  gateController.getReview
);
router.get(
  '/attempts/:attemptId/export',
  validate(attemptParamSchema, 'params'),
  validate(exportFormatQuerySchema, 'query'),
  gateController.exportAttempt
);
router.post(
  '/attempts/:attemptId/share-material',
  validate(attemptParamSchema, 'params'),
  validate(shareMaterialSchema),
  gateController.shareToMaterial
);

export default router;
