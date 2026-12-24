export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'AI LMS REST API',
    version: '1.7.0',
    description:
      'Full-stack AI Learning Management System API (Hybrid pgvector + FTS RAG, Step-by-Step Curriculum Teaching Engine, Quizzes, Study Plans, Assignment Grading, Durable Postgres Jobs).',
  },
  servers: [{ url: '/', description: 'Current server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: { summary: 'Health & Postgres status', security: [], responses: { '200': { description: 'OK' } } },
    },
    '/api/metrics/ai': {
      get: { summary: 'AI latency & token usage snapshot', responses: { '200': { description: 'Metrics JSON' } } },
    },
    '/api/auth/guest': {
      post: { summary: 'Issue signed ephemeral guest token (stored client-side in localStorage)', security: [], responses: { '201': { description: 'Guest token & profile' } } },
    },
    '/api/auth/me': {
      get: { summary: 'Resolve & upsert authenticated Clerk or guest user', responses: { '200': { description: 'User profile' } } },
    },
    '/api/assistant/chat': {
      post: { summary: 'Project-scoped AI LMS assistant chatbox (public rate-limited)', security: [], responses: { '200': { description: 'Assistant reply' } } },
    },
    '/api/assistant/nudge': {
      post: { summary: 'Generate spontaneous study-scoped companion comment (public rate-limited)', security: [], responses: { '200': { description: 'Study nudge text and mood' } } },
    },
    '/api/courses': {
      get: { summary: 'List owned & enrolled courses (?search=&page=&limit=&paginated=true)', responses: { '200': { description: 'Course list or paginated envelope' } } },
      post: { summary: 'Create course (PUBLIC or PRIVATE visibility, uploadPolicy)', responses: { '201': { description: 'Created course' } } },
    },
    '/api/courses/explore': {
      get: { summary: 'Browse public courses (?search=&page=&limit=&paginated=true)', responses: { '200': { description: 'Public course catalog' } } },
    },
    '/api/courses/join': {
      post: { summary: 'Join course by invite code', responses: { '201': { description: 'Enrollment created' } } },
    },
    '/api/courses/{id}': {
      get: { summary: 'Get course detail (member or owner)', responses: { '200': { description: 'Course detail' } } },
      put: { summary: 'Update course title, description, visibility, or uploadPolicy (owner only)', responses: { '200': { description: 'Updated course' } } },
      delete: { summary: 'Delete course (owner only)', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/courses/{id}/members': {
      get: { summary: 'List enrolled students (owner only)', responses: { '200': { description: 'Member roster' } } },
    },
    '/api/courses/{id}/members/{memberId}': {
      delete: { summary: 'Remove enrolled student from course (owner only)', responses: { '200': { description: 'Removed' } } },
    },
    '/api/courses/{id}/invite-code': {
      post: { summary: 'Regenerate course invite code (owner only)', responses: { '200': { description: 'New code' } } },
    },
    '/api/courses/{id}/enroll': {
      post: { summary: 'Enroll in public course', responses: { '201': { description: 'Enrolled' } } },
      delete: { summary: 'Leave enrolled course', responses: { '200': { description: 'Unenrolled' } } },
    },
    '/api/materials/{courseId}': {
      get: { summary: 'List course materials', responses: { '200': { description: 'Material list' } } },
    },
    '/api/materials/{courseId}/upload': {
      post: { summary: 'Upload PDF, DOCX, TXT, or Audio material (queued processing)', responses: { '201': { description: 'Material queued' } } },
    },
    '/api/materials/{courseId}/text': {
      post: { summary: 'Save manual text note (queued processing)', responses: { '201': { description: 'Note queued' } } },
    },
    '/api/materials/{materialId}/reader': {
      get: { summary: 'Read indexed chunks, page numbers, transcript & summary inside app', responses: { '200': { description: 'Material reader payload' } } },
    },
    '/api/materials/{materialId}/summary': {
      post: { summary: 'Generate or retrieve Hierarchical Map-Reduce study summary', responses: { '200': { description: 'Markdown summary' } } },
    },
    '/api/materials/{materialId}/reprocess': {
      post: { summary: 'Re-queue background processing', responses: { '200': { description: 'Reprocessing queued' } } },
    },
    '/api/materials/file/{materialId}': {
      get: { summary: 'Download material or redirect to pre-signed object storage URL', responses: { '200': { description: 'File stream / 302 redirect' } } },
    },
    '/api/materials/{materialId}': {
      delete: { summary: 'Delete material', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/courses/{id}/chat': {
      post: { summary: 'Unified Hybrid RAG Ask AI (Notes Only / Tutor Mode + persisted threads)', responses: { '200': { description: 'Answer & citations' } } },
    },
    '/api/courses/{id}/chat/threads': {
      get: { summary: 'List user Ask AI conversation threads', responses: { '200': { description: 'Thread list' } } },
    },
    '/api/courses/{id}/chat/threads/{threadId}': {
      get: { summary: 'Fetch thread messages', responses: { '200': { description: 'Thread detail' } } },
      delete: { summary: 'Delete chat thread', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/courses/{id}/curriculum/blueprint': {
      post: { summary: 'Generate editable CurriculumTrack + LessonUnits from Topic/Syllabus/Materials', responses: { '201': { description: 'Curriculum blueprint' } } },
    },
    '/api/courses/{id}/curriculum': {
      get: { summary: 'List curriculum tracks & student progress', responses: { '200': { description: 'Tracks array' } } },
    },
    '/api/courses/{id}/curriculum/{trackId}/units': {
      patch: { summary: 'Reorder, rename, add, or remove curriculum parts', responses: { '200': { description: 'Updated track' } } },
    },
    '/api/courses/{id}/curriculum/{trackId}': {
      delete: { summary: 'Delete curriculum track', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/curriculum/units/{unitId}': {
      get: { summary: 'Fetch lesson unit content, citations & microCheck', responses: { '200': { description: 'Lesson detail' } } },
    },
    '/api/curriculum/units/{unitId}/stream': {
      post: { summary: 'Stream step-by-step teaching via SSE (text/event-stream)', responses: { '200': { description: 'SSE token stream' } } },
    },
    '/api/curriculum/units/{unitId}/deep-dive': {
      post: { summary: 'Expand unit with deeper/simplify/example/custom branch', responses: { '201': { description: 'Deep dive entry' } } },
    },
    '/api/curriculum/units/{unitId}/complete': {
      post: { summary: 'Submit quick check and advance curriculum state', responses: { '200': { description: 'Completion & nextUnitId' } } },
    },
    '/api/curriculum/units/{unitId}/doubt': {
      post: { summary: 'Ask lesson-anchored doubt', responses: { '200': { description: 'Doubt answer' } } },
    },
    '/api/courses/{id}/quizzes/generate': {
      post: { summary: 'Generate 1-25 MCQs (sync 201 or async durable worker 202)', responses: { '201': { description: 'Ready quiz' }, '202': { description: 'Queued' } } },
    },
    '/api/courses/{id}/quizzes': {
      get: { summary: 'List course quizzes & durable statuses', responses: { '200': { description: 'Quiz list' } } },
    },
    '/api/quizzes/{id}': {
      get: { summary: 'Fetch sanitized quiz for attempt', responses: { '200': { description: 'Quiz without answers' } } },
      delete: { summary: 'Delete quiz (owner only)', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/quizzes/{id}/attempt': {
      post: { summary: 'Submit quiz attempt (-1 for skipped)', responses: { '201': { description: 'Graded attempt' } } },
    },
    '/api/quizzes/{id}/attempt/latest': {
      get: { summary: 'Review latest quiz attempt breakdown', responses: { '200': { description: 'Review breakdown' } } },
    },
    '/api/courses/{id}/study-plan': {
      post: { summary: 'Generate personalized multi-phase study plan (supports spanPreset / custom targetDate)', responses: { '201': { description: 'Study plan' } } },
      get: { summary: 'Get latest active study plan', responses: { '200': { description: 'Study plan' } } },
    },
    '/api/courses/{id}/study-plan/replan': {
      post: { summary: 'Replan study schedule around assignment evaluation strengths & gaps', responses: { '201': { description: 'Replanned study roadmap' } } },
    },
    '/api/courses/{id}/study-plans': {
      get: { summary: 'List all multi-time-span study plans for course', responses: { '200': { description: 'Study plans array' } } },
    },
    '/api/courses/{id}/study-plan/task': {
      patch: { summary: 'Toggle task checkbox persistence', responses: { '200': { description: 'Updated plan' } } },
    },
    '/api/courses/{id}/study-plan/{planId}': {
      delete: { summary: 'Delete saved study plan span', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/courses/{id}/assignments/generate': {
      post: { summary: 'Auto-generate course-grounded assignment prompt, tasks & strict grading rubric', responses: { '201': { description: 'Generated assignment' } } },
    },
    '/api/courses/{id}/assignments/{assignmentId}/submit': {
      post: { summary: 'Submit solution against generated assignment for strict AI scoring, strengths & gaps evaluation', responses: { '200': { description: 'Graded assignment' } } },
    },
    '/api/courses/{id}/assignments': {
      post: { summary: 'Grade direct text or document submission using Hybrid RAG course context', responses: { '201': { description: 'Rubric feedback' } } },
      get: { summary: 'List course assignments and evaluations', responses: { '200': { description: 'Assignment list' } } },
    },
    '/api/courses/{id}/assignments/{assignmentId}': {
      delete: { summary: 'Delete assignment', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/progress': {
      get: { summary: 'Dashboard counts, recent scores & per-course completion', responses: { '200': { description: 'Analytics' } } },
    },
    '/api/ssc/dashboard': {
      get: { summary: 'SSC CGL analytics dashboard, attempt history, pool stats & UR cutoff comparison', responses: { '200': { description: 'SSC dashboard' } } },
    },
    '/api/ssc/pool/stats': {
      get: { summary: 'SSC PYQ ingested question bank counts per tier & section', responses: { '200': { description: 'Pool stats' } } },
    },
    '/api/ssc/bank/questions': {
      get: { summary: 'Browse paginated SSC PYQ question bank filtered by subject, tier, passage mode & search', responses: { '200': { description: 'Paginated question bank slice & facet counts' } } },
    },
    '/api/ssc/cutoffs': {
      get: { summary: 'Get latest SSC CGL General (UR) cutoffs', responses: { '200': { description: 'Cutoff benchmarks' } } },
    },
    '/api/ssc/cutoffs/refresh': {
      post: { summary: 'Refresh live SSC CGL General (UR) cutoffs online with cached DB fallback', responses: { '200': { description: 'Updated cutoffs' } } },
    },
    '/api/ssc/attempts/start': {
      post: { summary: 'Draw randomized Tier 1 / Tier 2 / Sectional / DEST test from PYQ pool with unstoppable timer', responses: { '201': { description: 'Sanitized CBT payload' } } },
    },
    '/api/ssc/attempts/{attemptId}': {
      get: { summary: 'Fetch active CBT attempt state & server remaining timer', responses: { '200': { description: 'Attempt state' } } },
    },
    '/api/ssc/attempts/{attemptId}/answer': {
      put: { summary: 'Persist question choice, 5-state palette & per-question time telemetry', responses: { '200': { description: 'Saved' } } },
    },
    '/api/ssc/attempts/{attemptId}/advance-section': {
      post: { summary: 'Lock current Tier 2 section and start next timed section', responses: { '200': { description: 'Section state' } } },
    },
    '/api/ssc/attempts/{attemptId}/violation': {
      post: { summary: 'Record proctoring violation (auto-submits after 2 warnings on 3rd violation)', responses: { '200': { description: 'Violation status' } } },
    },
    '/api/ssc/attempts/{attemptId}/submit': {
      post: { summary: 'Auto-mark SSC Tier 1 (+2/-0.5) or Tier 2 (+3/-1) or DEST typing attempt', responses: { '200': { description: 'Graded review' } } },
    },
    '/api/ssc/attempts/{attemptId}/review': {
      get: { summary: 'View full SSC solution breakdown, time insights & cutoff comparison', responses: { '200': { description: 'Attempt review' } } },
    },
    '/api/ssc/attempts/{attemptId}/export': {
      get: { summary: 'Download historical SSC PYQ assessment in md, txt, csv, html, or json format', responses: { '200': { description: 'Attachment file' } } },
    },
    '/api/ssc/attempts/{attemptId}/share-material': {
      post: { summary: 'Export historical SSC PYQ attempt directly into AI LMS course Study Materials and queue RAG indexing', responses: { '201': { description: 'Created course material with direct URLs' } } },
    },
    '/api/gate/dashboard': {
      get: { summary: 'GATE CSE/IT & DA dashboard analytics, cutoffs, year papers, and history', responses: { '200': { description: 'GATE dashboard payload' } } },
    },
    '/api/gate/bank/questions': {
      get: { summary: 'Browse and search paginated GATE CSE/IT & DA question bank', responses: { '200': { description: 'Paginated GATE bank items' } } },
    },
    '/api/gate/attempts/start': {
      post: { summary: 'Start or resume timed 180-minute GATE mock, year shift, or subject drill', responses: { '201': { description: 'Active GATE attempt payload' } } },
    },
    '/api/gate/attempts/{attemptId}/answer': {
      put: { summary: 'Save MCQ/MSQ/NAT response and TCS iON palette state cleanly', responses: { '200': { description: 'Saved state' } } },
    },
    '/api/gate/attempts/{attemptId}/submit': {
      post: { summary: 'Auto-mark GATE MCQ (+1/-1/3, +2/-2/3), MSQ (exact set, 0 neg) & NAT (range, 0 neg)', responses: { '200': { description: 'Graded GATE review' } } },
    },
    '/api/gate/attempts/{attemptId}/export': {
      get: { summary: 'Download historical GATE assessment in md, txt, csv, html, or json format', responses: { '200': { description: 'Attachment file' } } },
    },
    '/api/gate/attempts/{attemptId}/share-material': {
      post: { summary: 'Share GATE PYQ mistakes or full paper into AI LMS Study Materials', responses: { '201': { description: 'Created course material' } } },
    },
    '/api/webhooks/clerk': {
      post: { summary: 'Clerk Svix user lifecycle sync webhook', security: [], responses: { '200': { description: 'Synced' } } },
    },
  },
} as const;

export function renderDocsHtml(): string {
  const rows = Object.entries(openApiSpec.paths)
    .flatMap(([path, methods]) =>
      Object.entries(methods as Record<string, { summary?: string }>).map(
        ([method, info]) =>
          `<tr><td><code>${method.toUpperCase()}</code></td><td><code>${path}</code></td><td>${
            info.summary || ''
          }</td></tr>`
      )
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${openApiSpec.info.title} — Reference</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1rem; color: #18181b; line-height: 1.5; }
    h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
    p.desc { color: #52525b; font-size: 0.9rem; margin-bottom: 1.25rem; }
    table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
    th, td { border: 1px solid #e4e4e7; padding: 0.5rem 0.75rem; text-align: left; vertical-align: top; }
    th { background: #f4f4f5; }
    code { background: #f4f4f5; padding: 0.1rem 0.3rem; border-radius: 4px; font-size: 0.82rem; }
  </style>
</head>
<body>
  <h1>${openApiSpec.info.title} (v${openApiSpec.info.version})</h1>
  <p class="desc">${openApiSpec.info.description} Raw schema: <a href="/api/docs.json">/api/docs.json</a></p>
  <table>
    <thead><tr><th>Method</th><th>Path</th><th>Summary</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}
