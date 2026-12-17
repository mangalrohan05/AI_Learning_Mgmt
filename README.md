# AI Learning Management System (AI LMS)

Full-stack **AI Learning Management System** (`v1.5.0`) built as an npm workspaces monorepo with **Next.js 15** (App Router, React 19, Tailwind CSS, Radix UI) and an **Express 4** TypeScript REST API backed by **PostgreSQL (`pgvector` + `tsvector`)** via **Prisma ORM**. Combines **Google Gemini** (`gemini-3.1-flash-lite`, `gemini-embedding-001`) and **Groq Whisper** (`whisper-large-v3-turbo`) for step-by-step AI tutoring, hybrid RAG document Q&A, algorithmic study planning, and automated rubric-based assignment grading.

- **Live Web App (Vercel):** [https://momome.vercel.app](https://momome.vercel.app)
- **Live Backend & OpenAPI Docs (Render):** [https://ai-learning-mgmt.onrender.com/health](https://ai-learning-mgmt.onrender.com/health) · [https://ai-learning-mgmt.onrender.com/api/docs](https://ai-learning-mgmt.onrender.com/api/docs)

---

## Core Capabilities

- **Step-by-Step Curriculum Teaching Engine (`Learn` Tab):** Decomposes syllabi, topics, or uploaded course materials into editable `CurriculumTrack` blueprints and `LessonUnit` steps, streamed in real time via **SSE** with rolling concept memory, micro-checks, branchable deep-dives (`simplify`, `deeper`, `example`, `custom`), and progress persistence.
- **Hybrid RAG & Material Processing Pipeline:** Ingests PDFs, DOCX files, pasted notes, and audio lectures into 768-dimensional `pgvector` embeddings plus PostgreSQL `tsvector` indexes queried via **Reciprocal Rank Fusion (RRF)** (`server/src/lib/rag.ts`). Includes an in-app **Material Reader Dialog** with hierarchical map-reduce summaries.
- **Durable Background Job Queue & Pluggable Storage:** Persists long-running material indexing and quiz generation tasks in a PostgreSQL `BackgroundJob` queue (`server/src/services/jobQueue.ts`) with startup recovery (`recoveryService.ts`) and configurable local-disk or S3/Cloudflare R2 storage (`server/src/services/storage/`).
- **Multi-Span Algorithmic Study Planner & Visual Roadmaps:** Schedules balanced study sessions, spaced revisions, and timed mock exams across selectable horizons (`1_month`, `2_week`, custom dates, or evaluation replanning) with interactive SVG zigzag roadway and DAG flowchart visualizations plus persistent task checkboxes.
- **AI Quizzes & Strict Rubric Grading:** Generates 1–25 MCQs grounded in course material, produces course-grounded assignments, grades student solutions out of `10` with structured **Strengths** and **Areas Lacking**, and triggers one-click evaluation-driven study replanning.
- **Dual Authentication & Course Governance:** Supports **Clerk JWT** authentication + **Svix** webhook sync (`server/src/routes/webhooks.ts`) alongside signed **HMAC-SHA256 Guest Sessions** (`POST /api/auth/guest`) for frictionless demo exploration without sign-up, plus `PUBLIC`/`PRIVATE` visibility, invite codes, and `OWNER_ONLY`/`COLLABORATIVE` upload policies.
- **AI Study Companion Widget:** Project-scoped floating assistant (`floating-chat-widget.tsx`) with proactive study nudges (`POST /api/assistant/nudge`) and a distraction-free Study Mode toggle.

---

## Architecture & Tech Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend (`client/`)** | Next.js `15.0.3` (App Router), React `19`, TypeScript `5.6`, Tailwind CSS `3.4` (`@tailwindcss/typography`), Radix UI (`dialog`, `dropdown-menu`, `tabs`, `slot`), Lucide Icons, `next-themes`, `sonner`, Recharts `3.11`, `react-markdown` (`remark-gfm`, `remark-math`, `rehype-katex`) |
| **Backend (`server/`)** | Node.js (`>=22`), Express `4.21`, TypeScript `5.6`, Zod `3.23`, Multer `2.0`, Helmet `8.3`, CORS, `express-rate-limit`, Pino `10.4`, OpenAPI `3.1.0` |
| **Database & Search** | PostgreSQL with `pgvector` (`vector(768)` cosine distance + GIN `tsvector` FTS + RRF), Prisma ORM `5.22` (`server/prisma/schema.prisma`) |
| **AI & Media** | `@langchain/google-genai`, `@langchain/core`, `@langchain/textsplitters`, Google Gemini (`gemini-3.1-flash-lite`, `gemini-embedding-001`), Groq Whisper (`whisper-large-v3-turbo`), `pdfjs-dist`, `mammoth` |
| **Auth & Storage** | `@clerk/nextjs`, `@clerk/backend`, `svix`, HMAC-SHA256 Guest Tokens, `@aws-sdk/client-s3` + `s3-request-presigner` (or local `./uploads`) |
| **Testing & CI** | Playwright `1.65` (7 Chromium E2E smoke specs), Node/TSX offline unit & contract suite (`14` tests), GitHub Actions CI |

---

## Project Structure

```text
├── client/
│   ├── src/app/                   # Landing (/), Sign-In/Up, Dashboard (/dashboard, /courses, /courses/[courseId], /explore)
│   ├── src/components/
│   │   ├── learn/                 # Step-by-step Curriculum Classroom (CourseLearn.tsx)
│   │   ├── study-plan/            # CourseStudyPlan.tsx, StudyPlanRoadway.tsx, StudyPlanFlowchart.tsx, studyPlanUtils.ts
│   │   ├── assignments/           # CourseAssignments.tsx (auto-generate, strict grading, replanning)
│   │   ├── quizzes/               # CourseQuizzes.tsx (1-25 MCQs, polling, attempt review)
│   │   ├── materials/             # MaterialUploader.tsx, MaterialList.tsx, MaterialReaderDialog.tsx
│   │   ├── chat/                  # floating-chat-widget.tsx, active-course-context.tsx
│   │   ├── auth/                  # guest-auth-provider.tsx, guest-login-button.tsx
│   │   └── layout/                # sidebar.tsx, atelier-backdrop.tsx, backend-wake-banner.tsx
│   ├── src/lib/api.ts             # Typed API client + SSE stream parser + Clerk/Guest Bearer auth
│   └── tests/smoke.spec.ts        # 7 Chromium Playwright E2E smoke tests
├── server/
│   ├── prisma/
│   │   ├── schema.prisma          # 15 models (User, Course, Enrollment, Material, DocumentChunk, Quiz, QuizAttempt, StudyPlan, Assignment, CurriculumTrack, LessonUnit, LessonProgress, ChatThread, ChatMessage, BackgroundJob)
│   │   ├── migrations/            # Ordered Prisma SQL migrations (including pgvector extension setup)
│   │   └── seed.ts                # Deterministic seeder populating 6 sample courses
│   ├── src/docs/openapi.ts        # OpenAPI 3.1.0 spec served at /api/docs and /api/docs.json
│   ├── src/lib/                   # rag.ts, ai.ts, teachingAi.ts, studyPlanner.ts, transcription.ts, guestAuth.ts, userSync.ts, telemetry.ts
│   ├── src/services/              # Core business logic, durable jobQueue.ts, recoveryService.ts, storage/
│   ├── src/controllers/           # Request handlers for all 8 route groups
│   ├── src/routes/                # Express routers (auth, assistant, courses, curriculum, materials, quizzes, progress, webhooks)
│   └── scripts/                   # test-unit.ts (offline contract suite), test-api.ts, test-phase3.ts
├── .github/workflows/ci.yml       # Lint, type-check, unit tests, and production build checks
└── package.json                   # npm workspaces root scripts (dev, build, lint, test, seed)
```

---

## Core API Endpoints (`OpenAPI 3.1.0`)

The complete interactive reference is generated from `server/src/docs/openapi.ts` and exposed at `GET /api/docs` and `GET /api/docs.json`.

- **System, Metrics & Auth:** `GET /health`, `GET /api/metrics/ai`, `POST /api/auth/guest`, `GET /api/auth/me`, `POST /api/webhooks/clerk`
- **Study Companion:** `POST /api/assistant/chat`, `POST /api/assistant/nudge`
- **Courses & Governance:** `GET/POST /api/courses`, `GET /api/courses/explore`, `POST /api/courses/join`, `GET/PUT/DELETE /api/courses/:id`, `GET /api/courses/:id/members`, `DELETE /api/courses/:id/members/:memberId`, `POST /api/courses/:id/invite-code`, `POST/DELETE /api/courses/:id/enroll`
- **Materials & Summaries:** `GET /api/materials/:courseId`, `POST /api/materials/:courseId/upload`, `POST /api/materials/:courseId/text`, `GET /api/materials/:materialId/reader`, `POST /api/materials/:materialId/summary`, `POST /api/materials/:materialId/reprocess`, `GET /api/materials/file/:materialId`, `DELETE /api/materials/:materialId`
- **Curriculum Teaching Engine:** `POST /api/courses/:id/curriculum/blueprint`, `GET /api/courses/:id/curriculum`, `PATCH /api/courses/:id/curriculum/:trackId/units`, `DELETE /api/courses/:id/curriculum/:trackId`, `GET /api/curriculum/units/:unitId`, `POST /api/curriculum/units/:unitId/stream` (SSE), `/deep-dive`, `/complete`, `/doubt`
- **Quizzes & Course RAG Chat:** `POST /api/courses/:id/quizzes/generate` (`201`/`202`), `GET /api/courses/:id/quizzes`, `GET/DELETE /api/quizzes/:id`, `POST /api/quizzes/:id/attempt`, `GET /api/quizzes/:id/attempt/latest`, `POST /api/courses/:id/chat`, `GET /api/courses/:id/chat/threads`
- **Study Planner & Assignments:** `GET/POST /api/courses/:id/study-plan`, `POST /api/courses/:id/study-plan/replan`, `GET /api/courses/:id/study-plans`, `PATCH /api/courses/:id/study-plan/task`, `DELETE /api/courses/:id/study-plan/:planId`, `POST /api/courses/:id/assignments/generate`, `POST /api/courses/:id/assignments/:assignmentId/submit`, `GET/POST /api/courses/:id/assignments`, `DELETE /api/courses/:id/assignments/:assignmentId`, `GET /api/progress`

---

## Local Setup

### Prerequisites
- **Node.js `>=22`** and npm
- **PostgreSQL** with `pgvector` enabled (e.g., [Neon](https://neon.tech))
- API credentials: **Clerk** (`CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`), **Google Gemini** (`GEMINI_API_KEY`), and **Groq** (`GROQ_API_KEY`)

### 1. Install Dependencies
```bash
git clone https://github.com/mangalrohan05/AI_Learning_Mgmt.git
cd AI_Learning_Mgmt
npm install
```

### 2. Configure Environment Variables
Copy the provided templates (`server/.env.example` and `client/.env.example`) and fill in your credentials:

```bash
# Backend environment (defaults: PORT=8000, CLIENT_URL=http://localhost:3000)
cp server/.env.example server/.env

# Frontend environment (defaults: NEXT_PUBLIC_API_URL=http://localhost:8000)
cp client/.env.example client/.env.local
```

> **Note:** On Windows Command Prompt / PowerShell, replace `cp` with `copy`. If `S3_*` variables are omitted in `server/.env`, uploaded materials are stored locally in `server/uploads`.

### 3. Run Database Migrations & Optional Seed
```bash
cd server
npx prisma migrate deploy
npx prisma generate
cd ..

# Optional: populate 6 starter courses with materials, quizzes, study plans & assignments
npm run seed
```

### 4. Start Development Servers
```bash
npm run dev
```

- **Frontend:** [http://localhost:3000](http://localhost:3000)
- **Backend API & Docs:** [http://localhost:8000/health](http://localhost:8000/health) · [http://localhost:8000/api/docs](http://localhost:8000/api/docs)

---

## Verification & Testing

```bash
# Type-check server and client
npm run lint -w server
npx tsc --noEmit -p client/tsconfig.json

# Run 14 offline backend unit & HTTP contract tests (no live DB or AI API keys required)
npm run test:unit -w server

# Build backend and frontend production bundles
npm run build

# Run 7 Chromium Playwright E2E smoke tests (inside client/)
npm run test:e2e -w client
```

Live integration suites (`npm run test:api -w server` and `npm run test:phase3 -w server`) are also available when connected to configured PostgreSQL and AI provider keys in `server/.env`.
