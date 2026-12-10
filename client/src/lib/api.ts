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

  submitAssignment: async (
    token: string,
    courseId: string,
    payload: { title?: string; text?: string; file?: globalThis.File }
  ): Promise<CourseAssignmentItem> => {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    let body: BodyInit;

    if (payload.file) {
      const formData = new FormData();
      if (payload.title) formData.append('title', payload.title);
      formData.append('file', payload.file);
      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({
        title: payload.title,
        text: payload.text,
      });
    }

    const res = await fetch(`${API_BASE_URL}/api/courses/${courseId}/assignments`, {
      method: 'POST',
      headers,
      body,
    });

    const data = await res.json();
    if (!res.ok) {
      throw new ApiError(res.status, data.error || 'Failed to evaluate assignment');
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
};
