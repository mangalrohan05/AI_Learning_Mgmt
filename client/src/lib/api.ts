/**
 * Typed API client for communicating with the Express backend.
 * Automatically attaches Clerk session token and parses error responses.
 */

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export class ApiError extends Error {
  public statusCode: number;
  public details?: any;

  constructor(statusCode: number, message: string, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

interface FetchOptions extends RequestInit {
  token?: string | null;
}

export async function apiClient<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const { token, headers = {}, ...rest } = options;

  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (token) {
    requestHeaders['Authorization'] = `Bearer ${token}`;
  }

  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const response = await fetch(url, {
    ...rest,
    headers: requestHeaders,
  });

  const contentType = response.headers.get('content-type');
  let data: any = null;

  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    let errorMessage = data?.error || response.statusText || 'Request failed';
    if (data?.details) {
      if (typeof data.details === 'string') {
        errorMessage = `${errorMessage}: ${data.details}`;
      } else if (Array.isArray(data.details)) {
        errorMessage = `${errorMessage}: ${data.details.join(', ')}`;
      } else if (typeof data.details === 'object') {
        const detailParts: string[] = [];
        for (const [key, value] of Object.entries(data.details)) {
          if (Array.isArray(value)) {
            detailParts.push(`${key}: ${value.join(', ')}`);
          } else if (value) {
            detailParts.push(`${key}: ${value}`);
          }
        }
        if (detailParts.length > 0) {
          errorMessage = `${errorMessage} (${detailParts.join('; ')})`;
        }
      }
    }
    throw new ApiError(response.status, errorMessage, data?.details);
  }

  return data as T;
}

// ── Types ─────────────────────────────────────────────────────

export interface CourseOwner {
  id?: string;
  name: string;
  email?: string;
}

export type MaterialType = 'PDF' | 'DOCX' | 'TXT' | 'AUDIO';
export type MaterialStatus = 'PENDING' | 'READY' | 'FAILED';
export type CourseVisibility = 'PUBLIC' | 'PRIVATE';
export type CourseUploadPolicy = 'OWNER_ONLY' | 'COLLABORATIVE';
export type CurriculumSourceType = 'SYLLABUS' | 'TOPIC' | 'MATERIALS' | 'HYBRID';
export type TeachingLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXAM_PREP';
export type DeepDiveMode = 'deeper' | 'simplify' | 'example' | 'custom';
export type StudyPhase = 'learn' | 'practice' | 'revision' | 'mock_exam' | 'final_review';
export type HorizonProfile = 'SPRINT' | 'BALANCED' | 'EXTENDED_MASTERY';
export type PacePreference = 'adaptive' | 'revision_heavy' | 'exam_focused';

export interface StudyPlanScheduleItem {
  id?: string;
  period: string;
  phase?: StudyPhase;
  topic: string;
  focusSummary?: string;
  milestoneTag?: string;
  tasks: string[];
  completedTasks?: boolean[];
  estimatedHours: number;
  dependsOn?: string[];
}

export interface StudyPlanMetadata {
  horizonProfile: HorizonProfile;
  pacePreference: PacePreference;
  daysRemaining: number;
  totalAvailableHours: number;
  coreWorkloadHours: number;
  mockExamsPlanned: number;
  revisionCyclesPlanned: number;
  strategyRationale: string;
  phaseHourBudget: Record<StudyPhase, number>;
}

export interface StudyPlanData {
  id: string;
  courseId: string;
  studentId: string;
  spanKey?: string;
  label?: string;
  plan: {
    title: string;
    overview: string;
    weeklySchedule: StudyPlanScheduleItem[];
    tips: string[];
    metadata?: StudyPlanMetadata;
  };
  createdAt?: string;
  updatedAt: string;
}

export interface AssignmentRubric {
  difficulty?: string;
  assignmentType?: string;
  estimatedMinutes?: number;
  focusTopics?: string[];
  criteria?: string[];
  sampleLengthHint?: string;
}

export interface AssignmentFeedbackData {
  score: number;
  verdict?: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  goodTopics?: string[];
  weakTopics?: string[];
  rubricBreakdown?: {
    criterion: string;
    earned: number;
    max: number;
    comment: string;
  }[];
}

export interface CourseAssignmentItem {
  id: string;
  courseId: string;
  studentId: string;
  title: string;
  prompt?: string | null;
  rubric?: AssignmentRubric | null;
  status?: 'ASSIGNED' | 'GRADED' | string;
  content?: string;
  score: number | null;
  feedback: AssignmentFeedbackData | null;
  submittedAt?: string | null;
  createdAt: string;
}

export interface LessonUnitSummary {
  id: string;
  orderIndex: number;
  moduleTitle: string;
  title: string;
  estimatedMinutes: number;
  learningObjectives: string[];
  searchQueries: string[];
  status: 'READY_TO_START' | 'GENERATING' | 'GENERATED' | 'FAILED';
  hasContent: boolean;
  completed: boolean;
  microCheckScore: number | null;
}

export interface CurriculumTrack {
  id: string;
  courseId: string;
  createdById: string;
  createdBy?: { id: string; name: string };
  title: string;
  overview: string | null;
  sourceType: CurriculumSourceType;
  level: TeachingLevel;
  createdAt: string;
  updatedAt: string;
  units: LessonUnitSummary[];
}

export interface LessonCitation {
  materialId?: string;
  materialName: string;
  snippet: string;
}

export interface LessonDeepDive {
  id: string;
  mode: DeepDiveMode;
  prompt?: string;
  contentMarkdown: string;
  createdAt: string;
}

export interface MicroCheckQuestion {
  index: number;
  question: string;
  options: string[];
  conceptTag: string;
  selectedAnswer?: number;
  correctAnswer?: number;
  isCorrect?: boolean;
  explanation?: string;
}

export type QuizStatus = 'GENERATING' | 'READY' | 'FAILED';

export interface MicroCheckState {
  completed: boolean;
  score: number | null;
  items: MicroCheckQuestion[];
}

export interface LessonUnitDetail {
  id: string;
  trackId: string;
  orderIndex: number;
  moduleTitle: string;
  title: string;
  estimatedMinutes: number;
  learningObjectives: string[];
  status: 'READY_TO_START' | 'GENERATING' | 'GENERATED' | 'FAILED';
  contentMarkdown: string | null;
  citations: LessonCitation[];
  grounded: boolean;
  deepDives: LessonDeepDive[];
  microCheck: MicroCheckState;
  prevUnitId: string | null;
  nextUnitId: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Material {
  id: string;
  courseId: string;
  uploaderId: string;
  name: string;
  type: MaterialType;
  status: MaterialStatus;
  storagePath: string;
  mimeType: string;
  size: number;
  summary?: string | null;
  transcript?: string | null;
  failureReason?: string | null;
  totalChunks?: number | null;
  indexedChunks?: number | null;
  createdAt: string;
  updatedAt: string;
  uploader?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface Course {
  id: string;
  title: string;
  description: string | null;
  visibility?: CourseVisibility;
  uploadPolicy?: CourseUploadPolicy;
  inviteCode?: string;
  ownerId?: string;
  isOwner?: boolean;
  owner?: CourseOwner;
  createdAt?: string;
  updatedAt?: string;
  materials?: Material[];
  enrollments?: { userId: string; enrolledAt?: string }[];
  _count?: {
    materials?: number;
    enrollments?: number;
  };
}

export interface ExploreCourse {
  id: string;
  title: string;
  description: string | null;
  visibility?: CourseVisibility;
  isOwner?: boolean;
  isEnrolled?: boolean;
  owner: {
    name: string;
  };
}

export interface UserProfile {
  id: string;
  clerkId: string;
  email: string;
  name: string;
  role: 'STUDENT' | 'INSTRUCTOR';
  isGuest?: boolean;
  createdAt: string;
}

export interface GuestSessionResponse {
  token: string;
  expiresAt: string;
  user: UserProfile;
}

export interface CourseMemberInfo {
  userId: string;
  name: string;
  email: string;
  enrolledAt: string;
}

export interface CourseMembersResponse {
  owner: {
    id: string;
    name: string;
    email: string;
  };
  uploadPolicy: CourseUploadPolicy;
  visibility: CourseVisibility;
  members: CourseMemberInfo[];
}

export interface MaterialReaderChunk {
  chunkIndex: number;
  content: string;
  metadata: {
    page?: number;
    pageStart?: number;
    pageEnd?: number;
    heading?: string;
  } | null;
}

export interface MaterialReaderResponse {
  id: string;
  courseId: string;
  name: string;
  type: MaterialType;
  status: MaterialStatus;
  summary: string | null;
  transcript: string | null;
  totalChunks: number;
  indexedChunks: number;
  chunks: MaterialReaderChunk[];
}

// ── API Functions ─────────────────────────────────────────────

export const api = {
  // Auth
  createGuestSession: () =>
    apiClient<GuestSessionResponse>('/api/auth/guest', { method: 'POST' }),

  getMe: (token: string) => apiClient<UserProfile>('/api/auth/me', { token }),

  askProjectAssistant: (
    data: {
      question: string;
      courseId?: string;
      courseTitle?: string;
      pageContext?: string;
      history?: { role: 'user' | 'assistant'; content: string }[];
    },
    token?: string | null
  ) =>
    apiClient<{
      answer: string;
      sources?: { materialName: string; snippet: string }[];
    }>('/api/assistant/chat', {
      method: 'POST',
      token: token || undefined,
      body: JSON.stringify(data),
    }),

  getAssistantNudge: (data: {
    userName?: string;
    courseTitle?: string;
    pageContext?: 'landing' | 'dashboard' | 'courses' | 'explore' | 'course' | 'auth';
    recentComments?: string[];
    mood?:
      | 'teasy'
      | 'encouraging'
      | 'playful_coach'
      | 'curious'
      | 'witty_focus'
      | 'celebratory';
  }) =>
    apiClient<{ comment: string; mood: string }>('/api/assistant/nudge', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Courses
  getCourses: (token: string) => apiClient<Course[]>('/api/courses', { token }),

  getCoursesPage: (
    token: string,
    params: { search?: string; page?: number; limit?: number } = {}
  ) => {
    const qs = new URLSearchParams({ paginated: 'true' });
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return apiClient<PaginatedResponse<Course>>(`/api/courses?${qs.toString()}`, { token });
  },

  getExploreCourses: (token: string) =>
    apiClient<ExploreCourse[]>('/api/courses/explore', { token }),

  getExploreCoursesPage: (
    token: string,
    params: { search?: string; page?: number; limit?: number } = {}
  ) => {
    const qs = new URLSearchParams({ paginated: 'true' });
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return apiClient<PaginatedResponse<ExploreCourse>>(
      `/api/courses/explore?${qs.toString()}`,
      { token }
    );
  },

  createCourse: (
    token: string,
    data: {
      title: string;
      description?: string;
      visibility?: CourseVisibility;
      uploadPolicy?: CourseUploadPolicy;
    }
  ) =>
    apiClient<Course>('/api/courses', {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getCourse: (token: string, courseId: string) =>
    apiClient<Course>(`/api/courses/${courseId}`, { token }),

  updateCourse: (
    token: string,
    courseId: string,
    data: {
      title?: string;
      description?: string;
      visibility?: CourseVisibility;
      uploadPolicy?: CourseUploadPolicy;
    }
  ) =>
    apiClient<Course>(`/api/courses/${courseId}`, {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }),

  getCourseMembers: (token: string, courseId: string) =>
    apiClient<CourseMembersResponse>(`/api/courses/${courseId}/members`, { token }),

  removeCourseMember: (token: string, courseId: string, memberId: string) =>
    apiClient<{ success: boolean; message: string }>(
      `/api/courses/${courseId}/members/${memberId}`,
      {
        method: 'DELETE',
        token,
      }
    ),

  regenerateInviteCode: (token: string, courseId: string) =>
    apiClient<{ inviteCode: string }>(`/api/courses/${courseId}/invite-code`, {
      method: 'POST',
      token,
    }),

  joinCourseByCode: (token: string, inviteCode: string) =>
    apiClient<{
      enrollment: { id: string; courseId: string; userId: string };
      course: { id: string; title: string; visibility: CourseVisibility };
    }>('/api/courses/join', {
      method: 'POST',
      token,
      body: JSON.stringify({ inviteCode }),
    }),

  deleteCourse: (token: string, courseId: string) =>
    apiClient<{ success: boolean; message: string }>(`/api/courses/${courseId}`, {
      method: 'DELETE',
      token,
    }),

  enrollCourse: (token: string, courseId: string) =>
    apiClient<{ id: string; courseId: string; userId: string }>(
      `/api/courses/${courseId}/enroll`,
      {
        method: 'POST',
        token,
      }
    ),

  unenrollCourse: (token: string, courseId: string) =>
    apiClient<{ success: boolean; message: string }>(
      `/api/courses/${courseId}/enroll`,
      {
        method: 'DELETE',
        token,
      }
    ),

  // Materials
  getMaterials: (token: string, courseId: string) =>
    apiClient<Material[]>(`/api/materials/${courseId}`, { token }),

  getMaterialReader: (token: string, materialId: string) =>
    apiClient<MaterialReaderResponse>(`/api/materials/${materialId}/reader`, { token }),

  createTextMaterial: (
    token: string,
    courseId: string,
    data: { title: string; content: string }
  ) =>
    apiClient<Material>(`/api/materials/${courseId}/text`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  deleteMaterial: (token: string, materialId: string) =>
    apiClient<{ success: boolean; message: string }>(`/api/materials/${materialId}`, {
      method: 'DELETE',
      token,
    }),

  downloadMaterial: async (token: string, materialId: string, fileName: string) => {
    const url = `${API_BASE_URL}/api/materials/file/${materialId}`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMsg = 'Failed to download file';
      try {
        const errorJson = await response.json();
        errorMsg = errorJson.error || errorMsg;
      } catch {
        // use default error message
      }
      throw new Error(errorMsg);
    }

    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  },

  summarizeMaterial: (token: string, materialId: string, force = false) =>
    apiClient<{ summary: string; cached: boolean }>(
      `/api/materials/${materialId}/summary`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ force }),
      }
    ),

  reprocessMaterial: (token: string, materialId: string) =>
    apiClient<{ success: boolean; message: string; status: string }>(
      `/api/materials/${materialId}/reprocess`,
      {
        method: 'POST',
        token,
      }
    ),

  // ── Phase 3: Quizzes ────────────────────────────────────────
  generateQuiz: (
    token: string,
    courseId: string,
    data: {
      materialId?: string;
      numQuestions?: number;
      difficulty?: 'easy' | 'medium' | 'hard';
      topic?: string;
      async?: boolean;
    }
  ) =>
    apiClient<{
      id: string;
      title: string;
      courseId: string;
      status: QuizStatus;
      totalQuestions: number;
      createdAt: string;
    }>(`/api/courses/${courseId}/quizzes/generate`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getCourseQuizzes: (token: string, courseId: string) =>
    apiClient<
      {
        id: string;
        courseId: string;
        title: string;
        status: QuizStatus;
        errorMessage?: string | null;
        questionCount: number;
        createdAt: string;
        latestAttempt: {
          id: string;
          score: number;
          completedAt: string;
        } | null;
      }[]
    >(`/api/courses/${courseId}/quizzes`, { token }),

  getQuizForTaking: (token: string, quizId: string) =>
    apiClient<{
      id: string;
      courseId: string;
      courseTitle: string;
      title: string;
      totalQuestions: number;
      questions: {
        index: number;
        question: string;
        options: string[];
      }[];
    }>(`/api/quizzes/${quizId}`, { token }),

  submitQuizAttempt: (token: string, quizId: string, answers: number[]) =>
    apiClient<{
      attemptId: string;
      quizId: string;
      quizTitle: string;
      score: number;
      totalQuestions: number;
      correctCount: number;
      results: {
        questionIndex: number;
        question: string;
        options: string[];
        selectedAnswer: number;
        correctAnswer: number;
        isCorrect: boolean;
        explanation: string;
      }[];
      completedAt: string;
    }>(`/api/quizzes/${quizId}/attempt`, {
      method: 'POST',
      token,
      body: JSON.stringify({ answers }),
    }),

  getLatestQuizReview: (token: string, quizId: string) =>
    apiClient<{
      attemptId: string;
      quizId: string;
      quizTitle: string;
      score: number;
      totalQuestions: number;
      correctCount: number;
      results: {
        questionIndex: number;
        question: string;
        options: string[];
        selectedAnswer: number;
        correctAnswer: number;
        isCorrect: boolean;
        explanation: string;
      }[];
      completedAt: string;
    }>(`/api/quizzes/${quizId}/attempt/latest`, { token }),

  deleteQuiz: (token: string, quizId: string) =>
    apiClient<{ success: boolean; message: string }>(`/api/quizzes/${quizId}`, {
      method: 'DELETE',
      token,
    }),

  // ── Phase 3: Study Planner (Multi-Span + Replan) ────────────
  createStudyPlan: (
    token: string,
    courseId: string,
    data: {
      hoursPerWeek: number;
      examDate?: string;
      spanDays?: number;
      spanKey?: string;
      label?: string;
      goal?: string;
      pacePreference?: PacePreference;
    }
  ) =>
    apiClient<StudyPlanData>(`/api/courses/${courseId}/study-plan`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  replanStudyFromEvaluation: (
    token: string,
    courseId: string,
    data: {
      assignmentId: string;
      targetDays?: number;
      hoursPerWeek?: number;
      pacePreference?: PacePreference;
    }
  ) =>
    apiClient<StudyPlanData>(`/api/courses/${courseId}/study-plan/replan`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getStudyPlans: (token: string, courseId: string) =>
    apiClient<StudyPlanData[]>(`/api/courses/${courseId}/study-plans`, { token }),

  getStudyPlan: (token: string, courseId: string) =>
    apiClient<StudyPlanData | null>(`/api/courses/${courseId}/study-plan`, { token }),

  toggleStudyPlanTask: (
    token: string,
    courseId: string,
    data: { planId?: string; scheduleIndex: number; taskIndex: number; completed: boolean }
  ) =>
    apiClient<StudyPlanData>(`/api/courses/${courseId}/study-plan/task`, {
      method: 'PATCH',
      token,
      body: JSON.stringify(data),
    }),

  deleteStudyPlan: (token: string, courseId: string, planId: string) =>
    apiClient<{ success: boolean; message: string }>(
      `/api/courses/${courseId}/study-plan/${planId}`,
      {
        method: 'DELETE',
        token,
      }
    ),

  // ── Phase 3: Auto-Generated Assignments & Strict Evaluation ─
  generateAssignment: (
    token: string,
    courseId: string,
    data: {
      topic?: string;
      difficulty?: 'easy' | 'medium' | 'hard';
      assignmentType?: 'analytical' | 'problem_solving' | 'case_study' | 'short_answer';
    } = {}
  ) =>
    apiClient<CourseAssignmentItem>(`/api/courses/${courseId}/assignments/generate`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  submitAssignedWork: async (
    token: string,
    courseId: string,
    assignmentId: string,
    payload: { text?: string; file?: globalThis.File }
  ): Promise<CourseAssignmentItem> => {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    let body: BodyInit;

    if (payload.file) {
      const formData = new FormData();
      if (payload.text) formData.append('text', payload.text);
      formData.append('file', payload.file);
      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ text: payload.text });
    }

    const res = await fetch(
      `${API_BASE_URL}/api/courses/${courseId}/assignments/${assignmentId}/submit`,
      { method: 'POST', headers, body }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new ApiError(res.status, data.error || 'Failed to grade assignment');
    }
    return data;
  },

  getCourseAssignments: (token: string, courseId: string) =>
    apiClient<CourseAssignmentItem[]>(`/api/courses/${courseId}/assignments`, { token }),

  deleteAssignment: (token: string, courseId: string, assignmentId: string) =>
    apiClient<{ success: boolean; message: string }>(
      `/api/courses/${courseId}/assignments/${assignmentId}`,
      {
        method: 'DELETE',
        token,
      }
    ),

  // ── Phase 3: Progress Analytics ─────────────────────────────
  getUserProgress: (token: string) =>
    apiClient<{
      counts: {
        courses: number;
        materialsUploaded: number;
        quizzesAttempted: number;
        assignmentsEvaluated: number;
      };
      averageQuizScore: number;
      recentScores: {
        id: string;
        name: string;
        quizTitle: string;
        courseTitle: string;
        score: number;
        date: string;
      }[];
      recentCourses?: {
        id: string;
        title: string;
        description: string | null;
        isOwner: boolean;
        materialsCount: number;
        quizzesCount: number;
      }[];
      courseProgress: {
        courseId: string;
        courseTitle: string;
        totalQuizzes: number;
        completedQuizzes: number;
        materialsCount?: number;
        assignmentsCount?: number;
        completionPercentage: number;
      }[];
    }>('/api/progress', { token }),

  // ── Phase 2: Step-by-Step Teaching Engine ───────────────────
  createCurriculumBlueprint: (
    token: string,
    courseId: string,
    data: {
      sourceType: CurriculumSourceType;
      topic?: string;
      syllabusText?: string;
      materialIds?: string[];
      level?: TeachingLevel;
    }
  ) =>
    apiClient<CurriculumTrack>(`/api/courses/${courseId}/curriculum/blueprint`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getCurriculumTracks: (token: string, courseId: string) =>
    apiClient<CurriculumTrack[]>(`/api/courses/${courseId}/curriculum`, { token }),

  updateCurriculumUnits: (
    token: string,
    courseId: string,
    trackId: string,
    units: {
      id?: string;
      moduleTitle: string;
      title: string;
      estimatedMinutes?: number;
      learningObjectives?: string[];
      searchQueries?: string[];
    }[]
  ) =>
    apiClient<CurriculumTrack>(`/api/courses/${courseId}/curriculum/${trackId}/units`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ units }),
    }),

  deleteCurriculumTrack: (token: string, courseId: string, trackId: string) =>
    apiClient<{ success: boolean; message: string }>(
      `/api/courses/${courseId}/curriculum/${trackId}`,
      {
        method: 'DELETE',
        token,
      }
    ),

  getLessonUnit: (token: string, unitId: string) =>
    apiClient<LessonUnitDetail>(`/api/curriculum/units/${unitId}`, { token }),

  streamLessonUnit: async (
    token: string,
    unitId: string,
    handlers: {
      force?: boolean;
      signal?: AbortSignal;
      onStatus?: (message: string) => void;
      onCitations?: (payload: { grounded: boolean; sources: LessonCitation[] }) => void;
      onChunk?: (text: string) => void;
      onMicroCheck?: (state: MicroCheckState) => void;
      onDone?: (payload: { cached: boolean; unitId: string }) => void;
    }
  ) => {
    const res = await fetch(`${API_BASE_URL}/api/curriculum/units/${unitId}/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ force: Boolean(handlers.force) }),
      signal: handlers.signal,
    });

    if (!res.ok) {
      let msg = res.statusText || 'Failed to stream lesson';
      try {
        const errJson = await res.json();
        msg = errJson.error || msg;
      } catch {
        // ignore JSON parse failure
      }
      throw new ApiError(res.status, msg);
    }

    if (!res.body) {
      throw new Error('Streaming response body unavailable');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const dispatchBlock = (rawBlock: string) => {
      const lines = rawBlock.split(/\r?\n/);
      let eventName = 'message';
      const dataParts: string[] = [];

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataParts.push(line.slice(5).trim());
        }
      }

      if (dataParts.length === 0) return;
      const dataStr = dataParts.join('\n');
      let parsed: any = null;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        parsed = dataStr;
      }

      switch (eventName) {
        case 'status':
          handlers.onStatus?.(parsed?.message || '');
          break;
        case 'citations':
          handlers.onCitations?.(parsed);
          break;
        case 'chunk':
          if (typeof parsed?.text === 'string') {
            handlers.onChunk?.(parsed.text);
          }
          break;
        case 'microCheck':
          handlers.onMicroCheck?.(parsed);
          break;
        case 'done':
          handlers.onDone?.(parsed);
          break;
        case 'error':
          throw new Error(parsed?.error || 'Lesson generation error');
        default:
          break;
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';
      for (const blk of blocks) {
        if (blk.trim()) dispatchBlock(blk);
      }
    }

    if (buffer.trim()) {
      dispatchBlock(buffer);
    }
  },

  addLessonDeepDive: (
    token: string,
    unitId: string,
    data: { mode: DeepDiveMode; customPrompt?: string }
  ) =>
    apiClient<{ deepDive: LessonDeepDive; deepDives: LessonDeepDive[] }>(
      `/api/curriculum/units/${unitId}/deep-dive`,
      {
        method: 'POST',
        token,
        body: JSON.stringify(data),
      }
    ),

  completeLessonUnit: (token: string, unitId: string, answers?: number[]) =>
    apiClient<{
      completed: boolean;
      microCheckScore: number | null;
      weakConcepts: string[];
      results: {
        questionIndex: number;
        question: string;
        options: string[];
        selectedAnswer: number;
        correctAnswer: number;
        isCorrect: boolean;
        explanation: string;
        conceptTag: string;
      }[];
      nextUnitId: string | null;
    }>(`/api/curriculum/units/${unitId}/complete`, {
      method: 'POST',
      token,
      body: JSON.stringify({ answers }),
    }),

  askLessonDoubt: (
    token: string,
    unitId: string,
    data: {
      question: string;
      history?: { role: 'user' | 'assistant'; content: string }[];
    }
  ) =>
    apiClient<{ answer: string; sources: LessonCitation[] }>(
      `/api/curriculum/units/${unitId}/doubt`,
      {
        method: 'POST',
        token,
        body: JSON.stringify(data),
      }
    ),

  // ── SSC CGL Prep APIs ─────────────────────────────────────────
  getSscDashboard: (token: string) =>
    apiClient<SscDashboardResponse>('/api/ssc/dashboard', { token }),

  getSscPoolStats: (token: string) =>
    apiClient<SscPoolStats>('/api/ssc/pool/stats', { token }),

  getSscBankQuestions: (
    token: string,
    params: {
      section?: SscSection | 'ALL';
      tier?: SscTier | 'ALL';
      englishFocus?: 'ALL' | 'STANDALONE_ONLY' | 'PASSAGE_ONLY';
      search?: string;
      page?: number;
      limit?: number;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.section) qs.set('section', params.section);
    if (params.tier) qs.set('tier', params.tier);
    if (params.englishFocus) qs.set('englishFocus', params.englishFocus);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString();
    return apiClient<SscBankListResponse>(
      `/api/ssc/bank/questions${queryStr ? `?${queryStr}` : ''}`,
      { token }
    );
  },

  refreshSscCutoffs: (token: string) =>
    apiClient<{
      refreshedFromLiveWeb: boolean;
      statusMessage: string;
      tier1Latest: SscCutoffBenchmarkItem | null;
      tier2Latest: SscCutoffBenchmarkItem | null;
      all: SscCutoffBenchmarkItem[];
    }>('/api/ssc/cutoffs/refresh', {
      method: 'POST',
      token,
    }),

  startSscAttempt: (
    token: string,
    data: {
      tier: SscTier;
      mode?: SscTestMode;
      targetSection?: SscSection;
      englishFocus?: SscEnglishFocus;
      unseenFirst?: boolean;
      resumeExisting?: boolean;
    }
  ) =>
    apiClient<SscActiveExamPayload>('/api/ssc/attempts/start', {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getSscAttempt: (token: string, attemptId: string) =>
    apiClient<
      | ({ expiredAndSubmitted: false } & SscActiveExamPayload)
      | { expiredAndSubmitted: true; attemptId: string }
    >(`/api/ssc/attempts/${attemptId}`, { token }),

  saveSscAnswer: (
    token: string,
    attemptId: string,
    data: {
      questionId?: string;
      selectedIdx?: number | null;
      state?: SscPaletteState;
      timeSpentSec?: number;
      typedText?: string;
      elapsedSeconds?: number;
    }
  ) =>
    apiClient<{ ok: boolean }>(`/api/ssc/attempts/${attemptId}/answer`, {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }),

  advanceSscTier2Section: (token: string, attemptId: string) =>
    apiClient<{
      autoSubmitted: boolean;
      sectionState?: SscAttemptSectionRuntimeState;
      expiresAt?: string;
      serverRemainingMs?: number;
    }>(`/api/ssc/attempts/${attemptId}/advance-section`, {
      method: 'POST',
      token,
    }),

  recordSscViolation: (
    token: string,
    attemptId: string,
    type:
      | 'TAB_SWITCH'
      | 'WINDOW_BLUR'
      | 'FULLSCREEN_EXIT'
      | 'COPY_PASTE_ATTEMPT'
      | 'DEVTOOLS_SHORTCUT'
  ) =>
    apiClient<{
      autoSubmitted: boolean;
      violationsCount: number;
      warningsRemaining?: number;
      maxWarnings: number;
      attempt?: SscAttemptReviewResponse;
    }>(`/api/ssc/attempts/${attemptId}/violation`, {
      method: 'POST',
      token,
      body: JSON.stringify({ type }),
    }),

  submitSscAttempt: (
    token: string,
    attemptId: string,
    data: {
      reason?: 'COMPLETED' | 'TIME_UP' | 'AUTO_SUBMITTED_CHEAT';
      responses?: Record<string, any>;
    } = {}
  ) =>
    apiClient<SscAttemptReviewResponse>(`/api/ssc/attempts/${attemptId}/submit`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getSscAttemptReview: (token: string, attemptId: string) =>
    apiClient<SscAttemptReviewResponse>(`/api/ssc/attempts/${attemptId}/review`, { token }),

  exportSscAttemptDownload: async (
    token: string,
    attemptId: string,
    format: SscExportFormat
  ): Promise<{ blob: Blob; fileName: string }> => {
    const res = await fetch(
      `${API_BASE_URL}/api/ssc/attempts/${attemptId}/export?format=${encodeURIComponent(format)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (!res.ok) {
      throw new Error('Could not export SSC PYQ assessment');
    }
    const cd = res.headers.get('content-disposition') || '';
    const match = cd.match(/filename="([^"]+)"/i);
    return {
      blob: await res.blob(),
      fileName: match?.[1] || `ssc-assessment.${format}`,
    };
  },

  shareSscAttemptToMaterial: (
    token: string,
    attemptId: string,
    data: {
      courseId?: string;
      createCourseTitle?: string;
      scope?: 'ALL' | 'WRONG_AND_SKIPPED';
      title?: string;
    }
  ) =>
    apiClient<SscShareMaterialResponse>(`/api/ssc/attempts/${attemptId}/share-material`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  // ── GATE CSE/IT & DA Prep Endpoints ──────────────────────────
  getGateDashboard: (token: string, stream: GateStream = 'CSE') =>
    apiClient<GateDashboardResponse>(`/api/gate/dashboard?stream=${stream}`, { token }),

  getGateYearPapers: (token: string, stream?: GateStream) =>
    apiClient<{ papers: GatePaperSummary[] }>(
      stream ? `/api/gate/papers?stream=${stream}` : '/api/gate/papers',
      { token }
    ),

  getGateBankQuestions: (
    token: string,
    params: {
      stream?: GateStream | 'ALL';
      subject?: string;
      questionType?: GateQuestionType | 'ALL';
      marks?: number | 'ALL';
      year?: number | 'ALL';
      search?: string;
      page?: number;
      limit?: number;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.stream) qs.set('stream', params.stream);
    if (params.subject) qs.set('subject', params.subject);
    if (params.questionType) qs.set('questionType', params.questionType);
    if (params.marks !== undefined) qs.set('marks', String(params.marks));
    if (params.year !== undefined) qs.set('year', String(params.year));
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return apiClient<GateBankListResponse>(`/api/gate/bank/questions?${qs.toString()}`, {
      token,
    });
  },

  refreshGateCutoffs: (token: string) =>
    apiClient<{
      latestByStream: Record<GateStream, GateCutoffBenchmarkItem | null>;
      all: GateCutoffBenchmarkItem[];
    }>('/api/gate/cutoffs/refresh', {
      method: 'POST',
      token,
    }),

  startGateAttempt: (
    token: string,
    data: {
      stream: GateStream;
      mode?: GateTestMode;
      targetSubject?: string;
      targetPaperCode?: string;
      questionTypeFilter?: GateQuestionType | 'ALL';
      unseenFirst?: boolean;
      resumeExisting?: boolean;
    }
  ) =>
    apiClient<GateActiveExamPayload>('/api/gate/attempts/start', {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getGateAttempt: (token: string, attemptId: string) =>
    apiClient<GateActiveExamPayload | GateAttemptReviewResponse>(
      `/api/gate/attempts/${attemptId}`,
      { token }
    ),

  saveGateAnswer: (
    token: string,
    attemptId: string,
    data: {
      questionId: string;
      selectedIndices?: number[] | null;
      natAnswer?: string | null;
      state?: SscPaletteState;
      timeSpentSec?: number;
    }
  ) =>
    apiClient<{ saved: boolean; questionId: string; remainingSeconds: number }>(
      `/api/gate/attempts/${attemptId}/answer`,
      {
        method: 'PUT',
        token,
        body: JSON.stringify(data),
      }
    ),

  recordGateViolation: (
    token: string,
    attemptId: string,
    type:
      | 'TAB_SWITCH'
      | 'WINDOW_BLUR'
      | 'FULLSCREEN_EXIT'
      | 'COPY_PASTE_ATTEMPT'
      | 'DEVTOOLS_SHORTCUT'
  ) =>
    apiClient<{
      autoSubmitted: boolean;
      violationsCount: number;
      maxWarnings: number;
      attempt?: GateAttemptReviewResponse;
      review?: GateAttemptReviewResponse;
    }>(`/api/gate/attempts/${attemptId}/violation`, {
      method: 'POST',
      token,
      body: JSON.stringify({ type }),
    }),

  submitGateAttempt: (
    token: string,
    attemptId: string,
    data: {
      reason?: 'COMPLETED' | 'TIME_UP' | 'AUTO_SUBMITTED_CHEAT';
      responses?: Record<string, any>;
    } = {}
  ) =>
    apiClient<GateAttemptReviewResponse>(`/api/gate/attempts/${attemptId}/submit`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  getGateAttemptReview: (token: string, attemptId: string) =>
    apiClient<GateAttemptReviewResponse>(`/api/gate/attempts/${attemptId}/review`, { token }),

  exportGateAttemptDownload: async (
    token: string,
    attemptId: string,
    format: SscExportFormat
  ): Promise<{ blob: Blob; fileName: string }> => {
    const res = await fetch(
      `${API_BASE_URL}/api/gate/attempts/${attemptId}/export?format=${encodeURIComponent(format)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) throw new Error('Could not export GATE assessment');
    const cd = res.headers.get('content-disposition') || '';
    const match = cd.match(/filename="([^"]+)"/i);
    return {
      blob: await res.blob(),
      fileName: match?.[1] || `gate-assessment.${format}`,
    };
  },

  shareGateAttemptToMaterial: (
    token: string,
    attemptId: string,
    data: {
      courseId?: string;
      createCourseTitle?: string;
      scope?: 'ALL' | 'WRONG_AND_SKIPPED';
      title?: string;
    }
  ) =>
    apiClient<SscShareMaterialResponse>(`/api/gate/attempts/${attemptId}/share-material`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),
};

// ── SSC CGL TypeScript Contracts ──────────────────────────────────

export type SscTier = 'TIER_1' | 'TIER_2';
export type SscSection =
  | 'REASONING'
  | 'GENERAL_AWARENESS'
  | 'QUANT'
  | 'ENGLISH'
  | 'COMPUTER';
export type SscTestMode = 'RANDOM_FULL' | 'SECTIONAL' | 'DEST_TYPING';
export type SscEnglishFocus = 'MIXED' | 'STANDALONE_ONLY' | 'PASSAGE_ONLY';
export type SscExportFormat = 'md' | 'txt' | 'csv' | 'html' | 'json';

export interface SscShareMaterialResponse {
  courseId: string;
  courseTitle: string;
  createdCourse: boolean;
  material: Material;
  materialsUrl: string;
  learnUrl: string;
}
export type SscAttemptStatus =
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'TIME_UP'
  | 'AUTO_SUBMITTED_CHEAT';
export type SscPaletteState =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked'
  | 'answered_marked';

export interface SscPoolStats {
  totalQuestions: number;
  bySection: Record<SscSection, number>;
  englishBreakdown?: {
    standalone: number;
    passageQuestions: number;
    passageSets: number;
  };
  bySourceTier: { TIER_1: number; TIER_2: number };
  tier1TargetCount: number;
  tier2TargetCount: number;
  tier1Ready: boolean;
  tier2Ready: boolean;
  isStarterBank: boolean;
}

export interface SscBankQuestionItem extends SscSanitizedQuestion {
  sourceTier: SscTier;
  correctOptionIndex: number;
  explanation: string | null;
}

export interface SscBankListResponse {
  items: SscBankQuestionItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  facets: {
    bySection: Record<SscSection | 'ALL', number>;
    byTier: Record<SscTier | 'ALL', number>;
    englishSplit: { standalone: number; passage: number };
  };
}

export interface SscCutoffBenchmarkItem {
  id: string;
  examCycle: string;
  tier: SscTier;
  category: string;
  postGroup: string;
  cutoffMarks: number;
  maxMarks: number;
  notes: string | null;
  sourceLabel: string;
  sourceUrl: string;
  isLatest: boolean;
  fetchedAt: string;
}

export interface SscDashboardResponse {
  poolStats: SscPoolStats;
  cutoffs: {
    tier1Latest: SscCutoffBenchmarkItem | null;
    tier2Latest: SscCutoffBenchmarkItem | null;
    all: SscCutoffBenchmarkItem[];
    stale: boolean;
  };
  activeAttempt: {
    id: string;
    title: string;
    tier: SscTier;
    mode: SscTestMode;
    serverRemainingMs: number;
  } | null;
  summary: {
    totalAttempts: number;
    tier1AttemptsCount: number;
    tier2AttemptsCount: number;
    tier1AvgScore: number | null;
    tier2AvgScore: number | null;
    tier1BestScore: number | null;
    tier2BestScore: number | null;
    avgAccuracyPct: number;
    tier1DeltaVsCutoff: number | null;
    tier2DeltaVsCutoff: number | null;
  };
  tier1TrendChart: {
    label: string;
    title: string;
    score: number;
    cutoff: number;
    date: string;
  }[];
  sectionAccuracy: {
    section: SscSection;
    label: string;
    attempted: number;
    correct: number;
    accuracyPct: number;
  }[];
  recentAttempts: {
    id: string;
    title: string;
    tier: SscTier;
    mode: SscTestMode;
    targetSection: SscSection | null;
    status: SscAttemptStatus;
    positiveMarks: number;
    negativeMarks: number;
    netScore: number;
    maxMarks: number;
    accuracyPct: number;
    violationsCount: number;
    cutoffMarks: number | null;
    cutoffDelta: number | null;
    submittedAt: string;
  }[];
}

export interface SscSanitizedQuestion {
  id: string;
  section: SscSection;
  examYear: number | null;
  shiftLabel: string | null;
  questionText: string;
  questionTextHi?: string | null;
  imageUrl?: string | null;
  options: [string, string, string, string];
  topicTag?: string | null;
  passageId?: string | null;
  passageText?: string | null;
  passagePrompt?: string | null;
}

export interface SscDrawnPaperSection {
  key: string;
  label: string;
  section: SscSection;
  moduleName: string;
  marksPositive: number;
  marksNegative: number;
  sectionTimeSeconds: number | null;
  timerGroupKey?: string;
  qualifyingOnly?: boolean;
  questionIds: string[];
}

export interface SscAttemptSectionRuntimeState {
  activeGroupIdx?: number;
  activeGroupStartedAt?: string;
  activeGroupExpiresAt?: string;
  lockedGroups?: string[];
  timerGroups?: { key: string; label: string; durationSeconds: number }[];
  destPassage?: {
    id: string;
    title: string;
    text: string;
    targetKeyDepressions: number;
  };
}

export interface SscActiveExamPayload {
  attempt: {
    id: string;
    tier: SscTier;
    mode: SscTestMode;
    targetSection: SscSection | null;
    title: string;
    status: SscAttemptStatus;
    startedAt: string;
    expiresAt: string;
    serverRemainingMs: number;
    durationSeconds: number;
    maxMarks: number;
    violationsCount: number;
    maxWarnings: number;
    violationLog: { type: string; at: string; strike: number }[];
  };
  sections: SscDrawnPaperSection[];
  questionsById: Record<string, SscSanitizedQuestion>;
  sectionState: SscAttemptSectionRuntimeState;
  responses: Record<string, any>;
}

export interface SscAttemptReviewResponse {
  attempt: {
    id: string;
    tier: SscTier;
    mode: SscTestMode;
    targetSection?: SscSection | null;
    title: string;
    status: SscAttemptStatus;
    startedAt: string;
    submittedAt: string;
    durationSeconds: number;
    positiveMarks?: number;
    negativeMarks?: number;
    netScore: number;
    maxMarks: number;
    accuracyPct: number;
    correctCount?: number;
    wrongCount?: number;
    unattemptedCount?: number;
    violationsCount: number;
    violationLog: { type: string; at: string; strike: number }[];
    computerQualifyingScore?: number | null;
    computerQualifyingPassed?: boolean | null;
  };
  cutoffBenchmark:
    | (SscCutoffBenchmarkItem & {
        scaledCutoffMarks: number | null;
        delta: number | null;
      })
    | null;
  sectionBreakdown?: {
    key: string;
    label: string;
    section: SscSection;
    totalQuestions: number;
    correct: number;
    wrong: number;
    unattempted: number;
    positiveMarks: number;
    negativeMarks: number;
    netMarks: number;
    maxMarks: number;
    accuracyPct: number;
    qualifyingOnly?: boolean;
    qualifyingPassed?: boolean;
  }[];
  solutions?: {
    questionId: string;
    sectionKey: string;
    section: SscSection;
    questionNo: number;
    selectedIdx: number | null;
    correctOptionIndex: number;
    paletteState: SscPaletteState;
    isEvaluated: boolean;
    outcome: 'CORRECT' | 'WRONG' | 'UNATTEMPTED' | 'MARKED_UNANSWERED';
    marksAwarded: number;
    timeSpentSec: number;
    speedTag: 'FAST_CORRECT' | 'SLOW' | 'NEGATIVE_TRAP' | 'NORMAL';
    questionText: string;
    imageUrl?: string | null;
    options: [string, string, string, string];
    explanation: string | null;
    examYear: number | null;
    shiftLabel: string | null;
    topicTag: string | null;
    passageId?: string | null;
    passageText?: string | null;
    passagePrompt?: string | null;
  }[];
  timeInsights?: {
    fastCorrectCount: number;
    slowCount: number;
    negativeTrapCount: number;
  };
  destPassage?: {
    id: string;
    title: string;
    text: string;
    targetKeyDepressions: number;
  } | null;
  destResult?: {
    keyDepressions: number;
    targetDepressions: number;
    durationSeconds: number;
    grossWpm: number;
    netWpm: number;
    errorPct: number;
    accuracyPct: number;
    qualified: boolean;
  } | null;
  typedText?: string;
}

// ── GATE CSE/IT & GATE DA TypeScript Contracts ─────────────────

export type GateStream = 'CSE' | 'DA';
export type GateQuestionType = 'MCQ' | 'MSQ' | 'NAT';
export type GateTestMode = 'FULL_MOCK' | 'YEAR_PAPER' | 'SUBJECT_DRILL';
export type GateAttemptStatus =
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'TIME_UP'
  | 'AUTO_SUBMITTED_CHEAT';

export interface GatePoolStats {
  totalQuestions: number;
  byStream: Record<GateStream, number>;
  byType: Record<GateQuestionType, number>;
  byStreamAndSubject: Record<GateStream, Record<string, number>>;
  streams: Record<
    GateStream,
    {
      code: GateStream;
      paperCode: string;
      title: string;
      shortTitle: string;
      description: string;
      subjects: string[];
    }
  >;
}

export interface GatePaperSummary {
  paperCode: string;
  stream: GateStream;
  examYear: number | null;
  shiftLabel: string;
  questionCount: number;
  totalMarks: number;
  mcqCount: number;
  msqCount: number;
  natCount: number;
}

export interface GateCutoffBenchmarkItem {
  id: string;
  examYear: number;
  stream: GateStream;
  organizingInstitute: string;
  generalCutoff: number;
  obcEwsCutoff: number;
  scStPwdCutoff: number;
  iitTargetMarks: number;
  maxMarks: number;
  sourceLabel: string;
  sourceUrl: string;
  isLatest: boolean;
  fetchedAt: string;
}

export interface GateSanitizedQuestion {
  id: string;
  stream: GateStream;
  subject: string;
  topic: string | null;
  examYear: number | null;
  paperCode: string | null;
  shiftLabel: string | null;
  questionType: GateQuestionType;
  marks: number;
  negativeMarks: number;
  questionText: string;
  options: string[];
}

export interface GateBankQuestionItem extends GateSanitizedQuestion {
  correctOptionIndices: number[];
  natAnswerMin: number | null;
  natAnswerMax: number | null;
  natDisplayAnswer: string | null;
  explanation: string | null;
}

export interface GateBankListResponse {
  data: GateBankQuestionItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: GatePoolStats;
}

export interface GateDashboardResponse {
  stream: GateStream;
  poolStats: GatePoolStats;
  cutoffs: {
    latestByStream: Record<GateStream, GateCutoffBenchmarkItem | null>;
    all: GateCutoffBenchmarkItem[];
  };
  yearPapers: GatePaperSummary[];
  activeAttempt: {
    id: string;
    title: string;
    stream: GateStream;
    mode: GateTestMode;
    remainingSeconds: number;
  } | null;
  overview: {
    totalAttempts: number;
    fullMocksCount: number;
    avgNormalizedScore: number | null;
    bestNormalizedScore: number | null;
    avgAccuracyPct: number;
    genCutoff: number;
    iitTarget: number;
    deltaVsCutoff: number | null;
  };
  trendChart: {
    label: string;
    title: string;
    score: number;
    cutoff: number;
    iitTarget: number;
    date: string;
  }[];
  subjectPerformance: {
    subject: string;
    correct: number;
    wrong: number;
    accuracyPct: number;
    scorePct: number;
  }[];
  recentAttempts: {
    id: string;
    title: string;
    stream: GateStream;
    mode: GateTestMode;
    targetSubject: string | null;
    targetPaperCode: string | null;
    status: GateAttemptStatus;
    positiveMarks: number;
    negativeMarks: number;
    netScore: number;
    maxMarks: number;
    normalizedPct: number;
    accuracyPct: number;
    violationsCount: number;
    cutoffMarks: number | null;
    cutoffDelta: number | null;
    submittedAt: string;
  }[];
}

export interface GateActiveExamPayload {
  attempt: {
    id: string;
    stream: GateStream;
    mode: GateTestMode;
    targetSubject: string | null;
    targetPaperCode: string | null;
    title: string;
    status: GateAttemptStatus;
    startedAt: string;
    expiresAt: string;
    durationSeconds: number;
    maxMarks: number;
    violationsCount: number;
    maxViolationWarnings: number;
    remainingSeconds: number;
  };
  sections: {
    key: 'GA' | 'CORE';
    label: string;
    questions: GateSanitizedQuestion[];
  }[];
  responses: Record<
    string,
    {
      selectedIndices?: number[] | null;
      natAnswer?: string | null;
      state?: SscPaletteState;
      timeSpentSec?: number;
    }
  >;
}

export interface GateAttemptReviewResponse {
  attempt: {
    id: string;
    stream: GateStream;
    mode: GateTestMode;
    targetSubject: string | null;
    targetPaperCode: string | null;
    title: string;
    status: GateAttemptStatus;
    startedAt: string;
    submittedAt: string;
    durationSeconds: number;
    positiveMarks: number;
    negativeMarks: number;
    netScore: number;
    maxMarks: number;
    accuracyPct: number;
    correctCount: number;
    wrongCount: number;
    unattemptedCount: number;
    violationsCount: number;
    violationLog: { type: string; at: string; count: number }[];
  };
  cutoffBenchmark: {
    examYear: number;
    organizingInstitute: string;
    generalCutoff: number;
    obcEwsCutoff: number;
    scStPwdCutoff: number;
    iitTargetMarks: number;
    scaledGenCutoff: number | null;
    delta: number | null;
  } | null;
  subjectBreakdown: {
    subject: string;
    totalQuestions: number;
    correct: number;
    wrong: number;
    unattempted: number;
    positiveMarks: number;
    negativeMarks: number;
    netMarks: number;
    maxMarks: number;
    accuracyPct: number;
  }[];
  typeBreakdown: {
    questionType: GateQuestionType;
    totalQuestions: number;
    correct: number;
    wrong: number;
    unattempted: number;
    positiveMarks: number;
    negativeMarks: number;
    netMarks: number;
    maxMarks: number;
    accuracyPct: number;
  }[];
  solutions: {
    questionId: string;
    sectionKey: 'GA' | 'CORE';
    subject: string;
    topic: string | null;
    questionType: GateQuestionType;
    marks: number;
    negativePenalty: number;
    questionNo: number;
    selectedIndices: number[];
    natAnswer: string | null;
    correctOptionIndices: number[];
    natAnswerMin: number | null;
    natAnswerMax: number | null;
    natDisplayAnswer: string | null;
    paletteState: SscPaletteState;
    isEvaluated: boolean;
    outcome: 'CORRECT' | 'WRONG' | 'UNATTEMPTED' | 'MARKED_UNANSWERED';
    marksAwarded: number;
    timeSpentSec: number;
    speedTag: 'FAST_CORRECT' | 'SLOW' | 'NEGATIVE_TRAP' | 'NORMAL';
    questionText: string;
    options: string[];
    explanation: string | null;
    examYear: number | null;
    shiftLabel: string | null;
  }[];
}
