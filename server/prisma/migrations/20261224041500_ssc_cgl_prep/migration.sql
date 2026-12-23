-- SSC CGL Prep enums
DO $$ BEGIN
  CREATE TYPE "SscTier" AS ENUM ('TIER_1', 'TIER_2');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SscSection" AS ENUM ('REASONING', 'GENERAL_AWARENESS', 'QUANT', 'ENGLISH', 'COMPUTER');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SscTestMode" AS ENUM ('RANDOM_FULL', 'SECTIONAL', 'DEST_TYPING');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SscAttemptStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'TIME_UP', 'AUTO_SUBMITTED_CHEAT');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- Normalized PYQ Question Pool
CREATE TABLE IF NOT EXISTS "SscQuestion" (
  "id" TEXT NOT NULL,
  "contentHash" TEXT NOT NULL,
  "sourceTier" "SscTier" NOT NULL DEFAULT 'TIER_1',
  "section" "SscSection" NOT NULL,
  "examYear" INTEGER,
  "shiftLabel" TEXT,
  "questionText" TEXT NOT NULL,
  "questionTextHi" TEXT,
  "imageUrl" TEXT,
  "options" JSONB NOT NULL DEFAULT '[]',
  "correctOptionIndex" INTEGER NOT NULL,
  "explanation" TEXT,
  "sourceFile" TEXT,
  "topicTag" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "SscQuestion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SscQuestion_contentHash_key" ON "SscQuestion"("contentHash");
CREATE INDEX IF NOT EXISTS "SscQuestion_section_sourceTier_idx" ON "SscQuestion"("section", "sourceTier");
CREATE INDEX IF NOT EXISTS "SscQuestion_examYear_idx" ON "SscQuestion"("examYear");

-- Timed Exam Attempts with server-anchored deadlines & violation logs
CREATE TABLE IF NOT EXISTS "SscTestAttempt" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tier" "SscTier" NOT NULL,
  "mode" "SscTestMode" NOT NULL DEFAULT 'RANDOM_FULL',
  "targetSection" "SscSection",
  "title" TEXT NOT NULL,
  "status" "SscAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "durationSeconds" INTEGER NOT NULL,
  "maxMarks" DOUBLE PRECISION NOT NULL,
  "drawnPaperSnapshot" JSONB NOT NULL DEFAULT '[]',
  "sectionState" JSONB NOT NULL DEFAULT '{}',
  "responses" JSONB NOT NULL DEFAULT '{}',
  "violationsCount" INTEGER NOT NULL DEFAULT 0,
  "violationLog" JSONB NOT NULL DEFAULT '[]',
  "positiveMarks" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "negativeMarks" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "netScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "accuracyPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "correctCount" INTEGER NOT NULL DEFAULT 0,
  "wrongCount" INTEGER NOT NULL DEFAULT 0,
  "unattemptedCount" INTEGER NOT NULL DEFAULT 0,
  "sectionBreakdown" JSONB NOT NULL DEFAULT '[]',
  "urCutoffSnapshot" DOUBLE PRECISION,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "SscTestAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SscTestAttempt_userId_createdAt_idx" ON "SscTestAttempt"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "SscTestAttempt_userId_tier_status_idx" ON "SscTestAttempt"("userId", "tier", "status");

DO $$ BEGIN
  ALTER TABLE "SscTestAttempt"
    ADD CONSTRAINT "SscTestAttempt_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- General (UR) Category Cutoff Benchmarks
CREATE TABLE IF NOT EXISTS "SscCutoffBenchmark" (
  "id" TEXT NOT NULL,
  "examCycle" TEXT NOT NULL,
  "tier" "SscTier" NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'UR',
  "postGroup" TEXT NOT NULL,
  "cutoffMarks" DOUBLE PRECISION NOT NULL,
  "maxMarks" DOUBLE PRECISION NOT NULL,
  "notes" TEXT,
  "sourceLabel" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "isLatest" BOOLEAN NOT NULL DEFAULT true,
  "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "SscCutoffBenchmark_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SscCutoffBenchmark_examCycle_tier_category_postGroup_key"
  ON "SscCutoffBenchmark"("examCycle", "tier", "category", "postGroup");
CREATE INDEX IF NOT EXISTS "SscCutoffBenchmark_tier_isLatest_idx"
  ON "SscCutoffBenchmark"("tier", "isLatest");
