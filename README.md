# AI Learning Management System (AI LMS)

Full-stack **AI Learning Management System** (`v1.5.0`) built as an npm workspaces monorepo with **Next.js 15** (App Router, React 19, Tailwind CSS, Radix UI) and an **Express 4** TypeScript REST API on **Neon PostgreSQL (`pgvector` + `tsvector`)** via **Prisma ORM**. Combines **Google Gemini** (`gemini-3.1-flash-lite`, `gemini-embedding-001`) with **Groq Whisper** (`whisper-large-v3-turbo`) for step-by-step AI tutoring, hybrid RAG, algorithmic study planning, and strict assignment grading.

- **Live Frontend (Vercel):** [https://momome.vercel.app](https://momome.vercel.app)
- **Live Backend & OpenAPI Docs (Render):** [https://ai-learning-mgmt.onrender.com/health](https://ai-learning-mgmt.onrender.com/health) · [https://ai-learning-mgmt.onrender.com/api/docs](https://ai-learning-mgmt.onrender.com/api/docs)

---

## Report Update Notes (Changes Since Previous Report / Phases 1–4)

If updating `AI_LMS_Minor_Project_Report.docx`, note the major additions implemented across recent commits (`8b2c560` → `5fce4f9`):

1. **Automated Step-by-Step Teaching Engine (`Learn` Tab):** Syllabus/Topic/Materials/Hybrid decomposition into `CurriculumTrack` → `LessonUnit` → `LessonProgress`, real-time **SSE streaming**, rolling concept memory, micro-checks, branchable deep-dives, and a stacked collapsible classroom outline + full-width lesson view.
2. **Hybrid RAG + Durable Background Jobs + Cloud Storage:** `pgvector` (768-dim) + PostgreSQL `tsvector` **Reciprocal Rank Fusion (RRF)** (`lib/rag.ts`), PostgreSQL-backed `BackgroundJob` queue (`services/jobQueue.ts`) with startup recovery (`recoveryService.ts`), S3/R2 storage provider abstraction (`services/storage/`), and an in-app **Material Reader Dialog** with hierarchical map-reduce summaries.
3. **Dual Authentication (Clerk + Ephemeral Guest Mode):** Clerk JWT + Svix webhook sync (`syncClerkUserSafely` resolving email conflicts/races) alongside signed HMAC-SHA256 `localStorage` **Guest Login** (`POST /api/auth/guest`) so evaluators can explore immediately without signup.
4. **Dashing AI Study Companion Widget:** Floating bottom-right project-scoped assistant (`floating-chat-widget.tsx`) with animated first-visit waving & named greeting, cursor-tracking eyes, spontaneous study-scoped AI nudges (`POST /api/assistant/nudge`) + micro-animations, and a distraction-free **Study Mode** toggle.
5. **Algorithmic Multi-Span Study Planner + Zigzag Roadway & DAG Flowchart:** Horizon-aware scheduling engine (`lib/studyPlanner.ts`) supporting multiple spans (`1_month`, `2_week`, `custom`, `evaluation_replan`), spaced-revision cycles, timed mocks, and exam tapers. Visualized by a top **Zigzag Study Roadway** (`StudyPlanRoadway.tsx` with walking scholar mascot & enlarged hover cards), a real-time **Animated SVG DAG Flowchart** (`StudyPlanFlowchart.tsx`), KPI rings, and live persisted task checkboxes (`studyPlanUtils.ts`).
6. **Auto-Generated Strict Assignments & Evaluation Replanning:** AI generates course-grounded assignments & rubrics (`POST /api/courses/:id/assignments/generate`), strictly grades student work out of `10` with structured **Strengths** & **Areas Lacking** (`.../submit`), and offers one-click **Evaluation-Driven Replanning** (`POST /api/courses/:id/study-plan/replan`).
7. **Course Governance, Seeded Demo Catalog & UI Polish:** `PUBLIC`/`PRIVATE` visibility, `OWNER_ONLY`/`COLLABORATIVE` upload policies, invite codes, collapsible sidebar, Atelier light-mode SVG backdrop + Obsidian dark mode, **6 pre-seeded courses** with full materials, quizzes, dual study spans, and assignments (`server/prisma/seed.ts`), plus **OpenAPI 3.1.0 docs** & `/api/metrics/ai`.

---

## Verified Technology Stack

| Layer | Technologies Used (from `package.json` & `src/`) |
| :--- | :--- |
| **Frontend** | Next.js `15.0.3` (App Router), React `19`, TypeScript `5.6`, Tailwind CSS `3.4` (`@tailwindcss/typography`), Radix UI (`dialog`, `dropdown-menu`, `tabs`, `slot`), Lucide Icons, `next-themes`, `sonner`, Recharts `3.11`, `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex` (`katex`) |
| **Backend** | Node.js (`>=22`), Express `4.21`, TypeScript `5.6`, Zod `3.23`, Multer `2.0`, Helmet `8.3`, CORS, `express-rate-limit`, Pino `10.4` structured logging, OpenAPI `3.1.0` |
| **Database & Search** | Neon Serverless PostgreSQL + `pgvector` (`vector(768)` cosine distance + GIN `tsvector` FTS + RRF), Prisma ORM `5.22` |
| **AI & Document Pipeline** | `@langchain/google-genai`, `@langchain/core`, `@langchain/textsplitters`, Google Gemini (`gemini-3.1-flash-lite`, `gemini-embedding-001`), Groq Audio API (`whisper-large-v3-turbo`), `pdfjs-dist` (PDF), `mammoth` (DOCX) |
| **Auth & Storage** | `@clerk/nextjs`, `@clerk/backend`, `svix` (webhooks), HMAC-SHA256 Guest JWTs, `@aws-sdk/client-s3` + `s3-request-presigner` (S3/R2 or local disk) |
| **Testing & Hosting** | Playwright `1.65` (Chromium E2E), custom Node/TSX unit & HTTP integration suites, Vercel (frontend `client/`), Render (backend `server/`), GitHub Actions CI |

---

## Repository Map (For Detailed Report Sections)

```text
├── client/
│   ├── src/app/                   # Landing (/), Sign-In/Up, Dashboard (/dashboard, /courses, /courses/[courseId], /explore)
│   ├── src/components/
│   │   ├── learn/                 # Step-by-step Curriculum Classroom (CourseLearn.tsx)
│   │   ├── study-plan/            # CourseStudyPlan.tsx, StudyPlanRoadway.tsx, StudyPlanFlowchart.tsx, studyPlanUtils.ts
│   │   ├── assignments/           # CourseAssignments.tsx (auto-generate, strict grading, replanning)
│   │   ├── quizzes/               # CourseQuizzes.tsx (1-25 MCQs, async polling, review)
│   │   ├── materials/             # MaterialUploader.tsx (Upload + Write Note), MaterialList.tsx, MaterialReaderDialog.tsx
│   │   ├── chat/                  # floating-chat-widget.tsx (mascot, eye tracking, nudges, Study Mode), active-course-context.tsx
│   │   ├── auth/                  # guest-auth-provider.tsx, guest-login-button.tsx
│   │   └── layout/                # sidebar.tsx (collapsible), atelier-backdrop.tsx, backend-wake-banner.tsx
│   ├── src/lib/api.ts             # Typed API client + SSE curriculum reader + Clerk/Guest Bearer auth
│   └── tests/smoke.spec.ts        # 7 Chromium Playwright E2E tests
└── server/
    ├── prisma/
    │   ├── schema.prisma          # 14 models: User, Course, Enrollment, Material, DocumentChunk, Quiz, QuizAttempt,
    │   │                          # StudyPlan, Assignment, CurriculumTrack, LessonUnit, LessonProgress, ChatThread/Message, BackgroundJob
    │   └── seed.ts                # Deterministic seeder: 6 complete courses with materials, quizzes, multi-span plans & assignments
    ├── src/docs/openapi.ts        # Live OpenAPI 3.1.0 spec (v1.5.0) rendered at /api/docs & /api/docs.json
    ├── src/lib/                   # rag.ts, ai.ts, teachingAi.ts, studyPlanner.ts, transcription.ts, guestAuth.ts, userSync.ts, telemetry.ts
    ├── src/services/              # curriculumService.ts, studyPlanService.ts, assignmentService.ts, quizService.ts,
    │                              # chatService.ts, materialService.ts, courseService.ts, progressService.ts, jobQueue.ts, recoveryService.ts, storage/
    ├── src/controllers/           # HTTP handlers for all 8 route groups
    ├── src/routes/                # auth, assistant, courses, curriculum, materials, quizzes, progress, webhooks
    └── scripts/                   # test-unit.ts (14 offline tests), test-api.ts, test-phase3.ts
```

---

## Core API Endpoints (`OpenAPI 1.5.0`)

Full machine-readable contract lives in `server/src/docs/openapi.ts` (live at `/api/docs.json`). Route groups mounted under `server/src/app.ts`:

- **System & Auth:** `GET /health`, `GET /api/docs`, `GET /api/metrics/ai`, `POST /api/auth/guest`, `GET /api/auth/me`, `POST /api/webhooks/clerk`
- **Global Companion:** `POST /api/assistant/chat`, `POST /api/assistant/nudge`
- **Courses & Governance:** `/api/courses`, `/api/courses/explore`, `/api/courses/join`, `/api/courses/:id` (`GET/PUT/DELETE`), `/:id/members`, `/:id/invite-code`, `/:id/enroll`
- **Materials & Summaries:** `/api/materials/:courseId` (`GET`, `/upload`, `/text`), `/api/materials/:materialId` (`/reader`, `/summary`, `/reprocess`, `DELETE`), `GET /api/materials/file/:materialId`
- **Teaching Engine:** `POST /api/courses/:id/curriculum/blueprint`, `GET /api/courses/:id/curriculum`, `PATCH /api/courses/:id/curriculum/:trackId/units`, `/api/curriculum/units/:unitId` (`GET`, `/stream` SSE, `/deep-dive`, `/complete`, `/doubt`)
- **Quizzes & Course RAG Chat:** `POST /api/courses/:id/quizzes/generate` (`201`/`202`), `/api/quizzes/:id` (`GET/DELETE`, `/attempt`, `/attempt/latest`), `/api/courses/:id/chat` & `/threads`
- **Multi-Span Study Planner:** `POST /api/courses/:id/study-plan`, `POST /api/courses/:id/study-plan/replan`, `GET /api/courses/:id/study-plans`, `GET /api/courses/:id/study-plan`, `PATCH /api/courses/:id/study-plan/task`, `DELETE /api/courses/:id/study-plan/:planId`
- **Auto Assignments & Analytics:** `POST /api/courses/:id/assignments/generate`, `POST /api/courses/:id/assignments/:assignmentId/submit`, `POST/GET /api/courses/:id/assignments`, `DELETE /api/courses/:id/assignments/:assignmentId`, `GET /api/progress`

---

## Local Setup & Verification Commands

```bash
npm install
cd server && npx prisma migrate deploy && npx prisma generate && cd ..
npm run seed          # Populates 6 demo courses + materials + quizzes + study plans + assignments
npm run dev           # Frontend :3000 + Backend :8000
```

Verification gates (all passing on commit `5fce4f9`):

- `npx tsc -p server/tsconfig.json --noUnusedLocals --noUnusedParameters --noEmit` & `client/tsconfig.json` — clean type & unused-symbol check
- `npm run test:unit -w server` — **14/14** offline unit & HTTP contract tests pass
- `npm run build -w server && npm run build -w client` — Prisma + `tsc` + Next.js production builds pass
- `npm run test:e2e -w client` — **7/7** Playwright Chromium E2E tests pass (guest persistence, floating mascot & Study Mode, flowchart & task checkboxes, auto-assignments & evaluation replanning)
- `npm run test:api -w server` & `npm run test:phase3 -w server` — live DB/AI integration verification suites
