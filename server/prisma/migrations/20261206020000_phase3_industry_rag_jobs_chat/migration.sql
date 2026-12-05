-- CreateEnums
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'QuizStatus') THEN
    CREATE TYPE "QuizStatus" AS ENUM ('GENERATING', 'READY', 'FAILED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'JobType') THEN
    CREATE TYPE "JobType" AS ENUM ('PROCESS_MATERIAL', 'GENERATE_QUIZ');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'JobStatus') THEN
    CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');
  END IF;
END $$;

-- Material: chunk coverage columns
ALTER TABLE "Material"
ADD COLUMN IF NOT EXISTS "totalChunks" INTEGER,
ADD COLUMN IF NOT EXISTS "indexedChunks" INTEGER;

-- DocumentChunk: PostgreSQL stored tsvector for Hybrid Search (BM25/FTS + pgvector)
ALTER TABLE "DocumentChunk"
ADD COLUMN IF NOT EXISTS "searchVector" tsvector GENERATED ALWAYS AS (to_tsvector('english', COALESCE("content", ''))) STORED;

CREATE INDEX IF NOT EXISTS "DocumentChunk_searchVector_idx"
ON "DocumentChunk" USING GIN ("searchVector");

-- Quiz: durable background status
ALTER TABLE "Quiz"
ADD COLUMN IF NOT EXISTS "status" "QuizStatus" NOT NULL DEFAULT 'READY',
ADD COLUMN IF NOT EXISTS "errorMessage" TEXT;

CREATE INDEX IF NOT EXISTS "Quiz_courseId_status_idx" ON "Quiz"("courseId", "status");

-- ChatThread & ChatMessage: persistent Ask AI conversations
CREATE TABLE IF NOT EXISTS "ChatThread" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "materialId" TEXT,
  "title" TEXT NOT NULL DEFAULT 'New conversation',
  "mode" TEXT NOT NULL DEFAULT 'strict',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ChatThread_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ChatMessage" (
  "id" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'strict',
  "sources" JSONB NOT NULL DEFAULT '[]',
  "cached" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BackgroundJob" (
  "id" TEXT NOT NULL,
  "type" "JobType" NOT NULL,
  "entityId" TEXT NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BackgroundJob_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ChatThread_courseId_userId_updatedAt_idx" ON "ChatThread"("courseId", "userId", "updatedAt");
CREATE INDEX IF NOT EXISTS "ChatMessage_threadId_createdAt_idx" ON "ChatMessage"("threadId", "createdAt");
CREATE INDEX IF NOT EXISTS "BackgroundJob_status_runAt_idx" ON "BackgroundJob"("status", "runAt");
CREATE INDEX IF NOT EXISTS "BackgroundJob_type_entityId_idx" ON "BackgroundJob"("type", "entityId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChatThread_courseId_fkey') THEN
    ALTER TABLE "ChatThread" ADD CONSTRAINT "ChatThread_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChatThread_userId_fkey') THEN
    ALTER TABLE "ChatThread" ADD CONSTRAINT "ChatThread_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChatThread_materialId_fkey') THEN
    ALTER TABLE "ChatThread" ADD CONSTRAINT "ChatThread_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChatMessage_threadId_fkey') THEN
    ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "ChatThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
