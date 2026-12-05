# AI LMS — Industry-Standard Improvement Audit & Automated Teaching Engine Plan

> **Purpose:** Engineering audit of the current `d:\Minor` codebase across AI pipeline, backend engine, database, API design, security, and UI/UX, plus a feasible architecture to evolve the app from **file summarization & Q&A** into a true **automated step-by-step teaching platform** driven by a syllabus, topic of interest, or course materials.
>
> **Status:** Proposal only — awaiting your command on which phase or items to implement.

---

## Table of Contents
1. [Part 1 — Automated Step-by-Step Teaching Engine (Syllabus & Topic Automation)](#part-1--automated-step-by-step-teaching-engine-syllabus--topic-automation)
   - [1.1 Feasibility Review of Your Proposed Strategy](#11-feasibility-review-of-your-proposed-strategy)
   - [1.2 Recommended Industry Strategy: Curriculum Blueprint + State-Carrying JIT Engine](#12-recommended-industry-strategy-curriculum-blueprint--state-carrying-jit-engine)
   - [1.3 Proposed Data Model (Prisma)](#13-proposed-data-model-prisma)
   - [1.4 API & Streaming Flow](#14-api--streaming-flow)
   - [1.5 UI/UX Integration (Keeping Summary Intact)](#15-uiux-integration-keeping-summary-intact)
2. [Part 2 — Full-Stack Audit to Reach Industry Standard](#part-2--full-stack-audit-to-reach-industry-standard)
   - [2.1 AI Pipeline & RAG Engine](#21-ai-pipeline--rag-engine)
   - [2.2 Backend Engine, Storage & Database Performance](#22-backend-engine-storage--database-performance)
   - [2.3 API Design, Privacy, Security & Observability](#23-api-design-privacy-security--observability)
   - [2.4 Frontend UI/UX & Pedagogy](#24-frontend-uiux--pedagogy)
3. [Part 3 — Command Menu (Phased Execution Backlog)](#part-3--command-menu-phased-execution-backlog)

---

## Part 1 — Automated Step-by-Step Teaching Engine (Syllabus & Topic Automation)

### Current Gap
Right now, the platform requires uploaded files or written notes before learning features activate (`CourseChat.tsx`, `MaterialService.summarizeMaterial`, `QuizService.generateQuiz`), and **Summary** (`server/src/services/materialService.ts` + `server/src/lib/ai.ts`) runs a **single LLM pass** (`longOutputModel`, `maxOutputTokens: 4096`) over at most `45,000` chars / `32` evenly sampled chunks. Even with structured headings (`Overview`, `Core Concepts & Details`, `Key Terms & Definitions`, `Key Takeaways`), a single 4k-token output call covering an entire chapter or book forces broad compression instead of deep teaching.

---

### 1.1 Feasibility Review of Your Proposed Strategy

**What you proposed:**
> Break the syllabus/topic into parts → send initial context to Gemini API to generate a prompt for each part → call Gemini sequentially in steps after completing each part, keeping per-call token limits intact while covering every topic thoroughly.

#### Where Your Intuition Is Completely Right
1. **Per-part generation breaks the single-output ceiling:** Calling Gemini once per lesson/subtopic lets each step dedicate `2,000–4,000` output tokens purely to *one* concept (deep intuition, edge cases, worked examples, code/math derivations) instead of compressing 15 topics into one 4,000-token response.
2. **Summary + Step-by-Step Lesson belong side-by-side:** Keeping quick **Summary** as a high-level revision sheet while adding sequential guided teaching gives students both fast review and deep mastery.
3. **Syllabus / Topic-First Entry:** Taking a syllabus outline or a topic of interest (even with zero PDFs uploaded) matches how real learners start studying.

#### Where the Naive Version Hits Feasibility Walls
| Limitation in Naive Approach | Why It Breaks in Practice |
| :--- | :--- |
| **1. Asking Gemini to generate *"a prompt for each part"* (meta-prompting)** | Generated prompts drift in tone, formatting, and depth; they cannot adapt to what the student misunderstood in Part 2 before generating Part 3; and meta-prompts consume output tokens without adding structure UI components can render. |
| **2. Passing raw conversation history forward across 10–20 steps ($O(N^2)$ token bloat)** | Gemini API calls are stateless. Appending full prior lessons (`2,500` tokens × `15` parts = `37,500+` input tokens by Part 15) spikes latency, burns free-tier TPM/RPM limits (`gemini-3.1-flash-lite`), and causes "lost in the middle" drift. |
| **3. Eagerly calling all parts back-to-back** | Generating 12 deep lessons in one HTTP session takes `60–180s`, risks Render proxy timeouts, wastes quota on parts the student hasn't opened yet, and creates a giant passive wall of text. |
| **4. No active verification loop before advancing** | Real automated teaching shouldn't just emit Part 1 → Part 2 → Part 3 passively. Without a 1–2 question comprehension check or doubt resolution at the end of a part, the student advances without feedback and later parts can't adapt to weak spots. |

---

### 1.2 Recommended Industry Strategy: Curriculum Blueprint + State-Carrying JIT Engine

Instead of generating **free-form prompts per part**, use a **3-tier pedagogical architecture** that preserves your per-part call budget while remaining fast, cheap, stateful, and interactive:

#### Stage A — Curriculum Blueprint Generation (1 fast structured call)
- **Inputs supported:**
  1. **Topic of Interest** (e.g., `"Distributed Consensus & Raft"`, level: `Beginner / Intermediate / Exam Prep`).
  2. **Pasted Syllabus / Curriculum Outline** (university syllabus, module bullets, week list).
  3. **Course Materials (existing uploaded PDFs/Notes/Audio)** — or a **hybrid** combining a syllabus *with* uploaded materials.
- **Output:** A persisted, user-editable **JSON Curriculum Tree** (`Modules` → `Ordered Lesson Parts`), where **each part** stores structured metadata—*not* a long prose prompt:
  - `order`, `title`, `learningObjectives[]`
  - `prerequisites[]` (keys/titles of earlier parts)
  - `searchQueries[]` (keywords used later for targeted RAG lookup against `DocumentChunk`)
  - `estimatedMinutes` & `depthLevel`
- **Why this wins:** The user immediately sees the full structured roadmap (and can edit, add, reorder, or split parts) in ~3–5 seconds before heavy lesson generation begins.

#### Stage B — Just-in-Time (JIT) State-Carrying Lesson Synthesis (1 streamed call per active part)
When the student opens **Part `k`** (with optional background prefetch of **Part `k + 1`** once Part `k` opens):
1. Assemble a **compact, fixed-size prompt (~3k–6k input tokens, $O(1)$ scaling instead of $O(N^2)$)**:
   - **Canonical System Template** (versioned teacher instructions in code, not AI-generated meta-prompts).
   - **Macro Map:** Full table of contents titles (`Parts 1..N`) so the model knows what comes before and after and avoids repeating or jumping ahead.
   - **Compact Prior State (`CoveredConceptSummary`, ~100–250 tokens):** Compressed 2–3 bullet recap of terminology/notation already taught in Parts `1..(k-1)` + any weak spots flagged from micro-checks.
   - **Targeted Material Grounding (if course has materials):** Query `DocumentChunk` using `part.searchQueries` (Hybrid Search, top 4–6 chunks) + cite exact source snippets. If no material matches a syllabus item, explicitly label external/general curriculum coverage so the student knows what came from their files vs. general knowledge.
   - **Target Part Spec:** `part.title` + `part.learningObjectives`.
2. **Stream the Lesson (SSE)** directly into the UI in structured pedagogical beats:
   - **Intuition & Why It Matters** (mental model + real-world analogy)
   - **Deep Dive / Core Mechanics** (thorough explanation, formulas/KaTeX, code/diagrams)
   - **Worked Walkthrough / Example** (step-by-step solved case)
   - **Common Mistakes & Exam Traps**
   - **Quick Check (1–2 interactive formative questions)** attached as structured metadata
3. **Persist `content` & `stateSummary` in Postgres** so revisiting Part `k` is instant (0 tokens spent), while keeping a **"Go Deeper on Sub-topic" / "Simplify with Analogy"** button on any part for dynamic branching!

#### Stage C — Part Completion, Doubt Resolution & Adaptive Next Step
- While studying Part `k`, an inline **"Ask about this Part"** drawer injects Part `k` + its RAG chunks into Tutor Mode so doubts never break the flow.
- Completing Part `k`'s **Quick Check** (or clicking **"Mark Complete"**) saves mastery status and appends a compact `2-sentence recap + weak-point flag` into the track's rolling summary (`coveredSummary`), then triggers **Part `k + 1`**.

#### Strategy Comparison
| Metric | Current App (`Summary`) | Naive Prompt-Chain Idea | Recommended Blueprint + JIT State Engine |
| :--- | :--- | :--- | :--- |
| **Output depth per syllabus** | ~1–2k tokens total (shallow) | ~2k–4k tokens **per part** (deep) | ~2k–4k tokens **per part** + on-demand "Go Deeper" |
| **Input token scaling by Part 15** | N/A | $O(N^2)$ — explodes context & quota | **$O(1)$ bounded** (~4k tokens via rolling state + RAG) |
| **Time to first useful screen** | 8–20s blocking | 60–180s if eager | **~3–5s** for Blueprint, **<1s TTFT** streaming per lesson |
| **Supports Topic/Syllabus w/o PDFs** | No (`READY` material required) | Yes | **Yes** (Syllabus, Topic, Materials, or Hybrid) |
| **Works across page reloads** | Only Summary cached | Only if saved in DB | **Fully persisted** (`Curriculum` + `LessonPart` + mastery) |

---

### 1.3 Proposed Data Model (Prisma)

Add to `server/prisma/schema.prisma`:

- **`CurriculumTrack`** (`1-to-many` from `Course`, optional `studentId` for personal vs. course-wide canonical track):
  - `id`, `courseId`, `createdById`
  - `sourceType`: enum `SYLLABUS | TOPIC | MATERIALS | HYBRID`
  - `sourceInput`: `String` (pasted syllabus text, topic prompt, or material IDs list)
  - `level`: enum `BEGINNER | INTERMEDIATE | ADVANCED` (or `EXAM_PREP`)
  - `title`, `overview`
  - `rollingState`: `Json` (compact covered concepts + detected weak areas across completed parts)
  - `createdAt`, `updatedAt`
- **`LessonUnit`** (`many-to-1` to `CurriculumTrack`):
  - `id`, `trackId`, `moduleIndex`, `lessonIndex`, `moduleTitle`, `title`
  - `learningObjectives`: `Json` (`string[]`)
  - `searchQueries`: `Json` (`string[]`)
  - `status`: enum `LOCKED | READY_TO_START | GENERATING | GENERATED | COMPLETED | FAILED` (avoid rigid locks—let learners preview any lesson, while tracking `COMPLETED`)
  - `contentMarkdown`: `String?` (persisted generated teaching module)
  - `subRecap`: `String?` (2–3 line compact state summary fed into subsequent calls)
  - `microCheck`: `Json?` (`{ question, options, correctAnswer, explanation }[]`)
  - `citations`: `Json?` (`{ materialName, snippet, chunkIndex }[]`)
  - `deepDives`: `Json?` (cached "Go Deeper" / "Give simpler analogy" expansions)
- **`LessonProgress`** (`unique([lessonUnitId, studentId])`):
  - `id`, `lessonUnitId`, `studentId`, `completed`, `microCheckScore`, `lastAccessedAt`

---

### 1.4 API & Streaming Flow

New routes under `/api/courses/:id/curriculum`:
- `POST /api/courses/:id/curriculum/blueprint` — Accepts `{ mode: 'syllabus' | 'topic' | 'materials' | 'hybrid', inputText?, topic?, level?, materialIds? }`, parses & saves the ordered `CurriculumTrack` + `LessonUnit[]`.
- `GET /api/courses/:id/curriculum` — Lists tracks and lesson completion status for the current course.
- `PATCH /api/courses/:id/curriculum/:trackId/units` — Reorder, rename, add, or remove lesson units before/during study.
- `GET /api/curriculum/units/:unitId/stream` (**SSE**) — Streams Part `k` generation live (`text/event-stream`) if not yet generated (or returns cached `contentMarkdown` immediately), then stores `contentMarkdown`, `subRecap`, `microCheck`, and `citations`.
- `POST /api/curriculum/units/:unitId/deep-dive` — Generates a focused follow-up section (e.g., `"Explain edge cases"`, `"Show Python implementation"`, `"Give a step-by-step derivation"`) without cluttering future main-path state.
- `POST /api/curriculum/units/:unitId/complete` — Grades `microCheck`, updates `LessonProgress` and `CurriculumTrack.rollingState` (weak spots carry forward to personalize the next part!).

---

### 1.5 UI/UX Integration (Keeping Summary Intact)

- **Keep Material Summaries unchanged in the `Materials` tab** (upgrade quality under the hood, keep the inline **Summarize / View Summary / Regenerate** UX intact).
- **Rename / Expand `Course` Creation + Add `Learn` Tab (Primary Step-by-Step Classroom):**
  - Optional step in **Create Course** (or inside the new **Learn** tab): *"Start from a Syllabus or Topic (Optional)"* — immediately builds the editable learning path even before any files are uploaded.
  - Inside `dashboard/courses/[courseId]/page.tsx`, add a **Learn (AI Classroom)** tab alongside `Materials`, `Ask AI`, `Quizzes`, `Study Plan`, `Assignments`:
    - **Left Rail:** Collapsible Syllabus / Module Outline showing parts, estimated minutes, `Completed` / `Ready` / `In Progress` badges, and completion percentage.
    - **Center Reader:** Clean distraction-free lesson view with KaTeX math, syntax-highlighted code blocks, grounded material citations, **"Simplify" / "Go Deeper"** inline actions, **Quick Check** card, and **"Complete & Continue to Part k+1"** CTA.
    - **Right/Drawer Context:** **"Ask Doubt on This Part"** slide-over anchored to the active unit's concept and retrieved notes.

---

## Part 2 — Full-Stack Audit to Reach Industry Standard

### 2.1 AI Pipeline & Engine

| # | Current Finding (Verified in Code) | Why It Matters | Industry-Standard Upgrade |
| :--- | :--- | :--- | :--- |
| **A1** | **Question length mismatch bug** — `server/src/services/chatService.ts:107` rejects questions `> 500` chars, while `server/src/routes/courses.ts:40` and `client/src/components/chat/CourseChat.tsx:354` allow up to `1000` chars. | Requests between 501–1000 chars pass frontend and Zod validation, then fail with HTTP `400` in the service layer. | Align `chatService.ts` and `tutorService.ts` to `1000` chars (or single shared validation constant). |
| **A2** | **Shallow single-pass summaries** — `materialService.ts:360-370` caps input at `45,000` chars / `32` chunks linearly and invokes `longOutputModel` (`4096` tokens) once. | Multi-chapter PDFs drop middle pages silently and summarize an entire textbook into ~4 short sections. | Implement **Hierarchical Map-Reduce Summarization** (summarize logical page ranges/chunks in parallel batches → synthesize structured final guide, cached in `Material.summary`). |
| **A3** | **Brittle JSON parsing** — `ai.ts:62-101` (`invokeStructuredJson`) strips markdown code fences via regex and calls `JSON.parse()` with 1 retry. | Occasional malformed escapes, prose preambles, or truncated arrays still fail structured flows (quizzes, study plan, assignment grading). | Use Gemini **native Structured Outputs** (`withStructuredOutput` / `responseSchema`) so JSON conforms strictly at decoding time, plus exponential backoff for `429`/`503`. |
| **A4** | **Silent `MAX_CHUNKS = 100` truncation** — `processingService.ts:170` drops all chunks beyond index 99 (~150k chars), yet sets `Material.status = 'READY'`. | Large textbooks look 100% indexed while Chapters 6–15 are missing from Ask AI & Quizzes. | Track `totalChunks` vs `indexedChunks` (or chunking coverage % in DB) and process full documents via queued batches with rate-aware throttling instead of silent truncation. |
| **A5** | **Pure vector `LIMIT 4` RAG (`chatService.ts:127-164`)** — No similarity threshold filtering, no hybrid keyword search, no chunk metadata (`page`, `heading`) populated (`processingService.ts:197` ignores `DocumentChunk.metadata`), no neighbor-chunk windowing (`chunkIndex ± 1`). | Exact symbol lookups (e.g., `"Dijkstra"`, `"TCP Tahoe"`, error codes, equation numbers) fail semantic search; irrelevant snippets pass to Tutor Mode; citations lack page numbers. | Add **Hybrid Search** (pgvector cosine + PostgreSQL `tsvector`/`GIN` full-text via Reciprocal Rank Fusion), set a minimum similarity cutoff, populate `{ pageNumber, heading }` in `DocumentChunk.metadata`, and expand top hits with adjacent chunks (`±1`). |
| **A6** | **Duplicate Tutor codebase (`tutorService.ts` + `POST /api/courses/:id/tutor`)** alongside unified `chatService.ts` (`mode: 'tutor'`). | Two slightly different code paths must be maintained (`tutorService` lacks `materialId` scoping and `chatCache`). | Consolidate `POST /:id/tutor` controller to delegate to `chatService.chatCourse(..., { mode: 'tutor' })` and remove duplicate query code. |
| **A7** | **No OCR fallback for scanned PDFs** — `processingService.ts:137-149` immediately marks scanned PDFs as `FAILED`. | Lecture slides exported as images or scanned textbook handouts cannot be used at all. | Add **Gemini Multimodal / Vision PDF page extraction** or Tesseract OCR fallback when `extractPdfText` yields empty text. |
| **A8** | **Assignment & Study Plan shallow grounding** — `assignmentService.ts:35,103-106,120` only injects the first `5` materials' summaries (`4000` chars max) and truncates submissions at `10,000` chars; `studyPlanService.ts:49` feeds only `m.summary.slice(0, 100)` + raw wrong quiz question strings. | Assignment grading misses specific theorems in chunks; Study Plans give generic weekly bullets unlinked to real modules. | Run **RAG retrieval against the assignment draft** to pull the exact relevant course chunks for grading; feed Curriculum/Module objectives into `studyPlanService` and allow longer submissions cleanly. |
| **A9** | **No SSE streaming anywhere** | Ask AI, Summaries, Quizzes, and Study Plans block UI behind loading spinners for 5–30 seconds. | Add **Server-Sent Events (`text/event-stream`)** streaming to Ask AI, Summaries, and Lesson Teaching endpoints (`<1s` time-to-first-token). |

---

### 2.2 Backend Engine, Storage & Database Performance

| # | Current Finding (Verified in Code) | Why It Matters | Industry-Standard Upgrade |
| :--- | :--- | :--- | :--- |
| **B1** | **Ephemeral local disk file storage (`localStorageProvider.ts`)** | On Render (and any container platform), `./uploads` resets on redeploy/spin-down. Only `TXT` and `AUDIO` transcripts have a DB `Material.transcript` fallback—PDF/DOCX downloads return `404` after container restart. | Migrate `StorageProvider` to **S3-compatible Object Storage** (Cloudflare R2, AWS S3, Neon Object Storage, or Upstash Blob) using short-lived pre-signed download/upload URLs while keeping the `StorageProvider` interface clean. |
| **B2** | **100 sequential single-row SQL `INSERT`s** — `processingService.ts:186-205` runs `await prisma.$executeRawUnsafe(...)` in a `for` loop for every chunk. | Up to 100 network round-trips to Neon PostgreSQL per document upload adds unnecessary latency and connection pressure. | Replace with a **single batched multi-row parameterized `INSERT`** (`UNNEST($1::text[], ...)` or single SQL statement in a transaction). |
| **B3** | **Fire-and-forget in-process jobs (`materialController.ts:57`, synchronous `quizService.ts`)** | Server restarts kill running material jobs silently (`recoveryService.ts` only cleans stale jobs after 10 mins); 25-question quizzes block an HTTP socket for 15–30s; closing the browser loses `pendingQuizzes` React state. | Introduce a **Durable Job Queue** (e.g., **Upstash QStash / Redis + BullMQ**, or Postgres `BackgroundJob` table using `SELECT ... FOR UPDATE SKIP LOCKED`) + persist `Quiz.status` (`GENERATING \| READY \| FAILED`) in DB so progress survives refreshes/restarts. |
| **B4** | **In-memory `ChatCache` (`chatCache.ts`)** | Unbounded `Map` can leak RAM under load, isn't shared across scaled instances, and clears on every cold start. | Move to **Redis (Upstash) or bounded LRU / DB cache**. |
| **B5** | **N+1 DB query in analytics** — `progressService.ts:123-156` runs `Promise.all(courses.map(...))` executing 2 queries per course. | Scales poorly for active students/instructors with 15+ courses. | Replace with two aggregated Prisma `groupBy` / SQL queries across all user courses at once. |
| **B6** | **Late audio size validation (`upload.ts:85-115`)** | Multer caps at `MAX_FILE_SIZE_MB` (`50 MB`), writing an oversized 40 MB audio file to temp disk before `validateFileSize` rejects it as `> 25 MB`. | Enforce audio limit via stream byte counting or dedicated audio route / pre-signed direct-to-object-storage upload. |
| **B7** | **Unused `Role` enum (`schema.prisma:18-21`)** & global upload permissions (`materialService.ts:141`) | Any enrolled student can upload/modify course space alongside the owner, and `INSTRUCTOR` role has no real capabilities. | Add per-course `uploadPolicy` (`OWNER_ONLY \| COLLABORATIVE`) and proper instructor/student permissions. |

---

### 2.3 API Design, Privacy, Security & Observability

| # | Current Finding (Verified in Code) | Why It Matters | Industry-Standard Upgrade |
| :--- | :--- | :--- | :--- |
| **S1** | **Unintended Course Privacy Leak (`courseService.ts:36-55`)** | `getExploreCourses` returns **every course in the entire database** that the caller doesn't own or isn't enrolled in. Private personal study courses appear on every other user's Explore feed! | Add `visibility: PRIVATE \| PUBLIC \| UNLISTED` + shareable `inviteCode` on `Course` (`default PRIVATE` or selectable in Create Course dialog). |
| **S2** | **No API Rate Limiting (`app.ts`)** | A single client can spam AI routes (`/chat`, `/quizzes/generate`, `/summary`, `/assignments`), exhausting Gemini/Groq API quotas and billing limits. | Add per-user & per-IP sliding-window rate limiters (e.g., `@upstash/ratelimit` or `express-rate-limit`), with stricter tiers on AI generation endpoints. |
| **S3** | **No Pagination or Server-Side Search** | `GET /api/courses`, `/explore`, `/materials/:courseId`, `/quizzes`, `/assignments` return entire unbounded lists (`explore/page.tsx` filters in-memory on the client). | Support `?search=&cursor=&limit=` query params cleanly on list endpoints. |
| **S4** | **Clerk Webhook Sync Missing (`auth.ts:48`)** | User `name` and `email` are fetched from Clerk only once when first created; updates or deletions in Clerk leave stale rows in `User`. | Add `POST /api/webhooks/clerk` verified via Svix signature (`user.updated`, `user.deleted`), and guard dev test tokens behind an explicit `ALLOW_TEST_TOKENS=true` env flag. |
| **S5** | **Security Headers & Request Telemetry** | Missing `helmet()`, request correlation IDs, graceful `SIGTERM` shutdown, structured logs (`pino`), OpenAPI/Swagger documentation, and AI token/latency/error observability. | Add `helmet()`, graceful shutdown closing Prisma/HTTP server cleanly, structured JSON logs with `requestId` + Gemini token usage tracking, and OpenAPI schema generation from Zod. |
| **S6** | **`$queryRawUnsafe` usage (`chatService.ts`, `tutorService.ts`, `processingService.ts`)** | While `$1/$2` placeholders are passed, industry standards prefer tagged parameterized `$queryRaw` / Prisma typed extensions to eliminate raw-SQL footguns. | Convert raw pgvector queries to `$queryRaw` tagged template literals with `::vector` casts. |

---

### 2.4 Frontend UI/UX & Pedagogy

| # | Current Finding (Verified in Code) | Why It Matters | Industry-Standard Upgrade |
| :--- | :--- | :--- | :--- |
| **U1** | **No LaTeX / Math Rendering (`client/src/components/ui/markdown.tsx`)** | Physics, CS algorithms, and Calculus formulas output raw `$O(n \log n)$` or `$$\frac{a}{b}$$` text in Summaries, Ask AI, and Quizzes. | Add `remark-math` + `rehype-katex` + KaTeX stylesheet + clean code-block copy buttons. |
| **U2** | **Ephemeral Ask AI Conversations (`CourseChat.tsx:51`)** | Reloading the page or clicking back to Dashboard wipes the entire chat & Tutor Mode thread; **Study Plan** and **Assignments** tabs also lose transient state on tab switch (unlike `Ask AI`/`Quizzes` which use `forceMount`). | Persist **Ask AI Threads** in PostgreSQL (`ChatThread` + `ChatMessage` tables) with thread history sidebar, and allow exporting notes/Q&A to Markdown. |
| **U3** | **Study Plan Tasks Are Static (`CourseStudyPlan.tsx:244`)** | Students see `CheckCircle2` icons, but cannot actually check off completed study tasks or see daily progress sync to the Dashboard. | Make Study Plan checklist items interactive and persisted in DB, feeding overall course completion metrics. |
| **U4** | **Background Job UX & Polling Gaps (`dashboard/courses/[courseId]/page.tsx:125`, `CourseQuizzes.tsx:106`)** | Material status polling silently stops after 2 minutes (`maxTicks = 30`); Quiz generation state lives only in browser memory (`pendingQuizzes` disappears if user switches routes or refreshes); cold-start server wake banner only appears on `/dashboard` (`dashboard/page.tsx:121`), not on deep-linked course/explore routes. | Move cold-start wake check into shared layout/API interceptor; poll until active jobs finish (or push updates via SSE); store `Quiz.status = 'GENERATING'` in DB so cards persist across page reloads. |
| **U5** | **No In-App Material Viewer / Side-by-Side Study** | Only uploaded notes/audio transcripts expand inline (`MaterialList.tsx:430`); PDFs/DOCX only offer raw file download, and Ask AI citations cannot scroll/highlight the referenced source page. | Add an in-app PDF/Markdown viewer drawer/split-pane so clicking a **Source citation** opens the exact document passage alongside Ask AI or the AI Classroom lesson. |
| **U6** | **Missing Course Enrollment UX Controls** | Instructors cannot see who is enrolled in their course, remove students, or manage course access beyond raw enrollment count. | Add a **Members / Settings** panel for course owners (enrolled roster, shareable invite link/code, Public/Private toggle, upload permissions). |

---

## Part 3 — Pre-Determined Execution Pipeline & Backlog

> **Pre-Determined Pipeline Order:** Execute strictly one part at a time, report full verification summary, and wait for user command before starting the next part:
> **Part 1 (Phase 1)** → **Part 2 (Phase 2)** → **Part 3 (Phase 3)** → **Part 4 (Phase 4)**
>
> **UI Design Constraint:** Keep every screen simple, clean, and knowledge-focused without heavy styling or decorative CSS.

### Part 1 / Phase 1 — High-Impact Fixes & Engineering Hardening *(Completed)*
- [x] **P1-1 (`A1`)**: Fix `chatService.ts` `500` vs `1000` char question limit bug (plus `tutorService.ts` via shared `constants.ts`).
- [x] **P1-2 (`B2`, `B5`, `S6`)**: Batch `DocumentChunk` vector `INSERT` (`UNNEST` via parameterized `$executeRaw`) + eliminate N+1 query in `progressService.ts` + convert `$queryRawUnsafe` pgvector queries to `$queryRaw`.
- [x] **P1-3 (`S1`, `S3`)**: Add `Course.visibility` (`PUBLIC` / `PRIVATE`) + `inviteCode` + `POST /api/courses/join` + server-side search & pagination on list endpoints & Explore/Courses UI.
- [x] **P1-4 (`S2`, `S5`, `S4 partial`)**: Add `helmet()`, Express rate limiting (stricter `25/min` on AI routes, `300/min` on API), explicit `ALLOW_TEST_TOKENS` guard, and graceful `SIGTERM`/`SIGINT` shutdown.
- [x] **P1-5 (`U1`, `U4`)**: Add KaTeX LaTeX math + minimal code copy buttons in `Markdown`, plus global Render cold-start wake banner in `DashboardLayout` and extended material polling window.

### Part 2 / Phase 2 — Automated Step-by-Step Teaching Engine *(Completed)*
- [x] **P2-1 (`Data Model & API`)**: Added `CurriculumTrack`, `LessonUnit`, and `LessonProgress` models + Neon Prisma migration + `/api/courses/:id/curriculum/*` & `/api/curriculum/units/*` endpoints.
- [x] **P2-2 (`Blueprint Engine`)**: Built Syllabus / Topic / Uploaded-Material / Hybrid Curriculum Generator (`teachingAi.ts`) with editable modular outline (`PATCH .../units`).
- [x] **P2-3 (`JIT Streaming Classroom`)**: Built State-Carrying Per-Part Lesson Engine with SSE live token streaming (`text/event-stream`), targeted pgvector RAG citations, compact `subRecap`/`rollingState` continuity ($O(1)$ prompt size), and `"Go Deeper"` / `"Simplify"` / `"Another Example"` / custom branch actions.
- [x] **P2-4 (`Active Recall Loop`)**: Added end-of-part 1–2 diagnostic Quick Check questions (`microCheck`) + weak-concept carry-forward + inline *"Ask a Doubt About This Part"* panel.
- [x] **P2-5 (`Learn Tab UI`)**: Added plain, knowledge-focused **Learn** tab (`CourseLearn.tsx`) inside courses + optional Syllabus/Topic quick-start in Create Course, keeping existing **Summary** completely intact.

### Part 3 / Phase 3 — Industry AI, RAG & Async Reliability Upgrades *(Completed)*
- [x] **P3-1 (`A2`, `A3`)**: Upgraded [ai.ts](file:///d:/Minor/server/src/lib/ai.ts) to Gemini native Structured Outputs (`withStructuredOutput`) with exponential `429`/`503` backoff + Hierarchical Map-Reduce deep summarization (`summarizeDocumentChunks`) in [materialService.ts](file:///d:/Minor/server/src/services/materialService.ts).
- [x] **P3-2 (`A4`, `A5`, `A7`)**: Built shared Hybrid Search ([rag.ts](file:///d:/Minor/server/src/lib/rag.ts): `pgvector` + PostgreSQL stored `tsvector` GIN FTS + RRF fusion + noise threshold + neighbor window expansion), extracted page/heading chunk metadata & scanned-PDF Gemini OCR fallback ([processingService.ts](file:///d:/Minor/server/src/services/processingService.ts)), and increased chunk limit to `MAX_CHUNKS_PER_MATERIAL` (`400`) with `totalChunks`/`indexedChunks` coverage tracking.
- [x] **P3-3 (`A6`, `U2`)**: Added persistent **Ask AI** conversations (`ChatThread`/`ChatMessage` in Postgres + list/load/delete endpoints + plain thread switcher in `CourseChat.tsx`) and consolidated duplicate `tutorService.ts` onto `chatService.ts`.
- [x] **P3-4 (`B3`, `U3`, `U4`)**: Added `Quiz.status` (`GENERATING` | `READY` | `FAILED`), durable PostgreSQL `BackgroundJob` worker (`jobQueue.ts` using `FOR UPDATE SKIP LOCKED` + startup lock/orphan recovery in `recoveryService.ts`), durable background quiz polling UI, and persisted interactive Study Plan checkboxes (`PATCH /study-plan/task`).
- [x] **P3-5 (`B1`)**: Added unified `StorageProvider` abstraction ([storageProvider.ts](file:///d:/Minor/server/src/services/storage/storageProvider.ts)) with S3/R2 pre-signed URL support (`S3StorageProvider` when configured) and extracted-text DB fallback across material types.

### Part 4 / Phase 4 — Production Observability, Testing & Polish *(Completed)*
- [x] **P4-1 (`S4`, `S5`)**: Added Clerk Svix webhook sync (`POST /api/webhooks/clerk` with raw-body verification), `pino` structured request/app logging (`X-Request-Id` correlation) + LLM token/latency telemetry (`GET /api/metrics/ai`), and OpenAPI 3.1 docs (`GET /api/docs`, `GET /api/docs.json`).
- [x] **P4-2 (`A8`, `U5`, `U6`)**: Upgraded assignment grading (`assignmentService.ts`) with course Hybrid RAG grounding, added in-app material/citation reader modal (`GET /api/materials/:materialId/reader` + `MaterialReaderDialog` wired into Materials, Ask AI, and Learn citations), and added Course Owner member roster & `CourseUploadPolicy` (`OWNER_ONLY` / `COLLABORATIVE`) settings (`GET/DELETE /api/courses/:id/members`).
- [x] **P4-3 (`QA`)**: Added offline backend unit/contract tests (`server/scripts/test-unit.ts`), extended live DB/API integration suites (`test-api.ts`, `test-phase3.ts`), added Playwright Chromium E2E smoke tests (`client/tests/smoke.spec.ts`), and added GitHub Actions CI workflow (`.github/workflows/ci.yml`).
