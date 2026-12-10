import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { upload } from '../middleware/upload';
import { aiRateLimiter } from '../middleware/rateLimit';
import {
  MAX_CHAT_HISTORY_CONTENT_LENGTH,
  MAX_CHAT_QUESTION_LENGTH,
} from '../config/constants';
import { courseController } from '../controllers/courseController';
import { chatController } from '../controllers/chatController';
import { quizController } from '../controllers/quizController';
import { studyPlanController } from '../controllers/studyPlanController';
import { assignmentController } from '../controllers/assignmentController';
import { curriculumController } from '../controllers/curriculumController';

const router = Router();

// Zod schemas
const createCourseSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100, 'Title cannot exceed 100 characters'),
  description: z.string().trim().max(500, 'Description cannot exceed 500 characters').optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  uploadPolicy: z.enum(['OWNER_ONLY', 'COLLABORATIVE']).optional(),
});

const updateCourseSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(100).optional(),
  description: z.string().trim().max(500).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  uploadPolicy: z.enum(['OWNER_ONLY', 'COLLABORATIVE']).optional(),
});

const memberParamSchema = z.object({
  id: z.string().min(1, 'Course ID is required'),
  memberId: z.string().min(1, 'Member ID is required'),
});

const joinCourseSchema = z.object({
  inviteCode: z.string().trim().min(4, 'Invite code is required').max(32),
});

const courseIdParamSchema = z.object({
  id: z.string().min(1, 'Course ID is required'),
});

const assignmentParamSchema = z.object({
  id: z.string().min(1, 'Course ID is required'),
  assignmentId: z.string().min(1, 'Assignment ID is required'),
});

const studyPlanParamSchema = z.object({
  id: z.string().min(1, 'Course ID is required'),
  planId: z.string().min(1, 'Plan ID is required'),
});

const chatBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question is required')
    .max(
      MAX_CHAT_QUESTION_LENGTH,
      `Question cannot exceed ${MAX_CHAT_QUESTION_LENGTH} characters`
    ),
  materialId: z.string().optional(),
  threadId: z.string().optional(),
  mode: z.enum(['strict', 'tutor']).optional(),
  persist: z.boolean().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(MAX_CHAT_HISTORY_CONTENT_LENGTH),
      })
    )
    .optional(),
});

const chatThreadParamSchema = z.object({
  id: z.string().min(1, 'Course ID is required'),
  threadId: z.string().min(1, 'Thread ID is required'),
});

const generateQuizSchema = z.object({
  materialId: z.string().optional(),
  numQuestions: z.number().int().min(1).max(25).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  topic: z.string().trim().max(120).optional(),
  async: z.boolean().optional(),
});

const studyPlanSchema = z.object({
  hoursPerWeek: z.number().min(1).max(60).default(6),
  examDate: z.string().optional(),
  spanDays: z.number().int().min(2).max(365).optional(),
  spanKey: z.string().trim().max(40).optional(),
  label: z.string().trim().max(80).optional(),
  goal: z.string().max(400).optional(),
  pacePreference: z.enum(['adaptive', 'revision_heavy', 'exam_focused']).optional(),
});

const replanFromEvalSchema = z.object({
  assignmentId: z.string().min(1, 'Assignment ID is required'),
  targetDays: z.number().int().min(5).max(90).optional(),
  hoursPerWeek: z.number().min(1).max(60).optional(),
  pacePreference: z.enum(['adaptive', 'revision_heavy', 'exam_focused']).optional(),
});

const toggleStudyTaskSchema = z.object({
  planId: z.string().optional(),
  scheduleIndex: z.number().int().min(0),
  taskIndex: z.number().int().min(0),
  completed: z.boolean(),
});

const generateAssignmentSchema = z.object({
  topic: z.string().trim().max(160).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  assignmentType: z
    .enum(['analytical', 'problem_solving', 'case_study', 'short_answer'])
    .optional(),
});

const curriculumTrackParamSchema = z.object({
  id: z.string().min(1, 'Course ID is required'),
  trackId: z.string().min(1, 'Track ID is required'),
});

const createBlueprintSchema = z.object({
  sourceType: z.enum(['SYLLABUS', 'TOPIC', 'MATERIALS', 'HYBRID']),
  topic: z.string().trim().max(500).optional(),
  syllabusText: z.string().trim().max(25000).optional(),
  materialIds: z.array(z.string()).optional(),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXAM_PREP']).optional(),
});

const updateTrackUnitsSchema = z.object({
  units: z
    .array(
      z.object({
        id: z.string().optional(),
        moduleTitle: z.string().trim().min(1).max(120),
        title: z.string().trim().min(1).max(160),
        estimatedMinutes: z.number().int().min(5).max(120).optional(),
        learningObjectives: z.array(z.string().trim().min(1)).max(8).optional(),
        searchQueries: z.array(z.string().trim().min(1)).max(6).optional(),
      })
    )
    .min(1)
    .max(30),
});

// All course routes require authentication
router.use(requireAuth);

// GET /api/courses - List courses owned or enrolled (supports ?search=&page=&limit=&paginated=true)
router.get('/', courseController.getCourses);

// GET /api/courses/explore - Explore PUBLIC courses (not owned & not enrolled)
// Placed before /:id to prevent shadowing
router.get('/explore', courseController.getExploreCourses);

// POST /api/courses/join - Join any course using an invite code
router.post('/join', validate(joinCourseSchema), courseController.joinByInviteCode);

// POST /api/courses - Create course (caller becomes owner)
router.post('/', validate(createCourseSchema), courseController.createCourse);

// GET /api/courses/:id - Details (owner or enrolled only)
router.get('/:id', validate(courseIdParamSchema, 'params'), courseController.getCourseById);

// PUT /api/courses/:id - Update course (owner only)
router.put(
  '/:id',
  validate(courseIdParamSchema, 'params'),
  validate(updateCourseSchema),
  courseController.updateCourse
);

// POST /api/courses/:id/invite-code - Regenerate course invite code (owner only)
router.post(
  '/:id/invite-code',
  validate(courseIdParamSchema, 'params'),
  courseController.regenerateInviteCode
);

// GET /api/courses/:id/members - List enrolled members & settings (owner only)
router.get(
  '/:id/members',
  validate(courseIdParamSchema, 'params'),
  courseController.getMembers
);

// DELETE /api/courses/:id/members/:memberId - Remove enrolled member (owner only)
router.delete(
  '/:id/members/:memberId',
  validate(memberParamSchema, 'params'),
  courseController.removeMember
);

// DELETE /api/courses/:id - Delete course (owner only)
router.delete('/:id', validate(courseIdParamSchema, 'params'), courseController.deleteCourse);

// POST /api/courses/:id/enroll - Enroll in PUBLIC course (non-owner only, prevents duplicate)
router.post('/:id/enroll', validate(courseIdParamSchema, 'params'), courseController.enrollInCourse);

// DELETE /api/courses/:id/enroll - Leave an enrolled course
router.delete('/:id/enroll', validate(courseIdParamSchema, 'params'), courseController.unenrollFromCourse);

// POST /api/courses/:id/chat - Hybrid RAG answer + persistent Ask AI thread
router.post(
  '/:id/chat',
  aiRateLimiter,
  validate(courseIdParamSchema, 'params'),
  validate(chatBodySchema),
  chatController.chat
);

// GET /api/courses/:id/chat/threads - List persisted Ask AI threads for user
router.get(
  '/:id/chat/threads',
  validate(courseIdParamSchema, 'params'),
  chatController.listThreads
);

// GET /api/courses/:id/chat/threads/:threadId - Fetch messages inside thread
router.get(
  '/:id/chat/threads/:threadId',
  validate(chatThreadParamSchema, 'params'),
  chatController.getThread
);

// DELETE /api/courses/:id/chat/threads/:threadId - Delete Ask AI thread
router.delete(
  '/:id/chat/threads/:threadId',
  validate(chatThreadParamSchema, 'params'),
  chatController.deleteThread
);

// POST /api/courses/:id/quizzes/generate - Generate MCQ quiz from course materials
router.post(
  '/:id/quizzes/generate',
  aiRateLimiter,
  validate(courseIdParamSchema, 'params'),
  validate(generateQuizSchema),
  quizController.generateQuiz
);

// GET /api/courses/:id/quizzes - List quizzes for course
router.get(
  '/:id/quizzes',
  validate(courseIdParamSchema, 'params'),
  quizController.listQuizzes
);

// POST /api/courses/:id/study-plan - Generate or replace personalized study plan
router.post(
  '/:id/study-plan',
  aiRateLimiter,
  validate(courseIdParamSchema, 'params'),
  validate(studyPlanSchema),
  studyPlanController.createOrReplace
);

// POST /api/courses/:id/study-plan/replan - Replan schedule directly from assignment evaluation gaps
router.post(
  '/:id/study-plan/replan',
  aiRateLimiter,
  validate(courseIdParamSchema, 'params'),
  validate(replanFromEvalSchema),
  studyPlanController.replanFromEvaluation
);

// GET /api/courses/:id/study-plans - List all multi-time-span plans for user in course
router.get(
  '/:id/study-plans',
  validate(courseIdParamSchema, 'params'),
  studyPlanController.listPlans
);

// GET /api/courses/:id/study-plan - Retrieve latest active study plan
router.get(
  '/:id/study-plan',
  validate(courseIdParamSchema, 'params'),
  studyPlanController.getPlan
);

// PATCH /api/courses/:id/study-plan/task - Toggle interactive task completion
router.patch(
  '/:id/study-plan/task',
  validate(courseIdParamSchema, 'params'),
  validate(toggleStudyTaskSchema),
  studyPlanController.toggleTask
);

// DELETE /api/courses/:id/study-plan/:planId - Remove a saved study plan span
router.delete(
  '/:id/study-plan/:planId',
  validate(studyPlanParamSchema, 'params'),
  studyPlanController.deletePlan
);

// POST /api/courses/:id/assignments/generate - Auto-generate course assignment prompt & rubric
router.post(
  '/:id/assignments/generate',
  aiRateLimiter,
  validate(courseIdParamSchema, 'params'),
  validate(generateAssignmentSchema),
  assignmentController.generate
);

// POST /api/courses/:id/assignments/:assignmentId/submit - Submit response against generated assignment & hard-grade
router.post(
  '/:id/assignments/:assignmentId/submit',
  aiRateLimiter,
  validate(assignmentParamSchema, 'params'),
  upload.single('file'),
  assignmentController.submitAssigned
);

// POST /api/courses/:id/assignments - Direct evaluation fallback (text or file upload)
router.post(
  '/:id/assignments',
  aiRateLimiter,
  validate(courseIdParamSchema, 'params'),
  upload.single('file'),
  assignmentController.evaluate
);

// GET /api/courses/:id/assignments - List past evaluations
router.get(
  '/:id/assignments',
  validate(courseIdParamSchema, 'params'),
  assignmentController.list
);

// DELETE /api/courses/:id/assignments/:assignmentId - Delete past evaluation
router.delete(
  '/:id/assignments/:assignmentId',
  validate(assignmentParamSchema, 'params'),
  assignmentController.deleteAssignment
);

// POST /api/courses/:id/curriculum/blueprint - Build step-by-step teaching outline
router.post(
  '/:id/curriculum/blueprint',
  aiRateLimiter,
  validate(courseIdParamSchema, 'params'),
  validate(createBlueprintSchema),
  curriculumController.createBlueprint
);

// GET /api/courses/:id/curriculum - List curriculum tracks & unit progress
router.get(
  '/:id/curriculum',
  validate(courseIdParamSchema, 'params'),
  curriculumController.listTracks
);

// PATCH /api/courses/:id/curriculum/:trackId/units - Edit, reorder, add, or remove units
router.patch(
  '/:id/curriculum/:trackId/units',
  validate(curriculumTrackParamSchema, 'params'),
  validate(updateTrackUnitsSchema),
  curriculumController.updateTrackUnits
);

// DELETE /api/courses/:id/curriculum/:trackId - Delete curriculum track
router.delete(
  '/:id/curriculum/:trackId',
  validate(curriculumTrackParamSchema, 'params'),
  curriculumController.deleteTrack
);

export default router;
