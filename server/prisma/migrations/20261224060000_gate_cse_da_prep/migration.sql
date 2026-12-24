-- GATE CSE/IT & GATE DA Prep enums
DO $$ BEGIN
  CREATE TYPE "GateStream" AS ENUM ('CSE', 'DA');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "GateQuestionType" AS ENUM ('MCQ', 'MSQ', 'NAT');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "GateTestMode" AS ENUM ('FULL_MOCK', 'YEAR_PAPER', 'SUBJECT_DRILL');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "GateAttemptStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'TIME_UP', 'AUTO_SUBMITTED_CHEAT');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- Normalized GATE CSE/IT & GATE DA Question Pool
CREATE TABLE IF NOT EXISTS "GateQuestion" (
  "id" TEXT NOT NULL,
  "contentHash" TEXT NOT NULL,
  "stream" "GateStream" NOT NULL,
  "subject" TEXT NOT NULL,
  "topic" TEXT,
  "examYear" INTEGER,
  "paperCode" TEXT,
  "shiftLabel" TEXT,
  "questionType" "GateQuestionType" NOT NULL DEFAULT 'MCQ',
  "marks" INTEGER NOT NULL DEFAULT 1,
  "negativeMarks" DOUBLE PRECISION NOT NULL DEFAULT 0.333333,
  "questionText" TEXT NOT NULL,
  "options" JSONB NOT NULL DEFAULT '[]',
  "correctOptionIndices" JSONB NOT NULL DEFAULT '[]',
  "natAnswerMin" DOUBLE PRECISION,
  "natAnswerMax" DOUBLE PRECISION,
  "natDisplayAnswer" TEXT,
  "explanation" TEXT,
  "sourceTag" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "GateQuestion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GateQuestion_contentHash_key" ON "GateQuestion"("contentHash");
CREATE INDEX IF NOT EXISTS "GateQuestion_stream_subject_idx" ON "GateQuestion"("stream", "subject");
CREATE INDEX IF NOT EXISTS "GateQuestion_stream_questionType_marks_idx" ON "GateQuestion"("stream", "questionType", "marks");
CREATE INDEX IF NOT EXISTS "GateQuestion_stream_paperCode_idx" ON "GateQuestion"("stream", "paperCode");
CREATE INDEX IF NOT EXISTS "GateQuestion_examYear_idx" ON "GateQuestion"("examYear");

-- Timed GATE Exam Attempts with server-anchored deadlines & violation logs
CREATE TABLE IF NOT EXISTS "GateTestAttempt" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "stream" "GateStream" NOT NULL,
  "mode" "GateTestMode" NOT NULL DEFAULT 'FULL_MOCK',
  "targetSubject" TEXT,
  "targetPaperCode" TEXT,
  "title" TEXT NOT NULL,
  "status" "GateAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "durationSeconds" INTEGER NOT NULL,
  "maxMarks" DOUBLE PRECISION NOT NULL,
  "drawnPaperSnapshot" JSONB NOT NULL DEFAULT '[]',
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
  "subjectBreakdown" JSONB NOT NULL DEFAULT '[]',
  "typeBreakdown" JSONB NOT NULL DEFAULT '[]',
  "qualifyingCutoffSnapshot" DOUBLE PRECISION,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "GateTestAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "GateTestAttempt_userId_createdAt_idx" ON "GateTestAttempt"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "GateTestAttempt_userId_stream_status_idx" ON "GateTestAttempt"("userId", "stream", "status");

DO $$ BEGIN
  ALTER TABLE "GateTestAttempt"
    ADD CONSTRAINT "GateTestAttempt_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- Verified GATE Cutoff Benchmarks (GEN / OBC-NCL / SC-ST-PwD)
CREATE TABLE IF NOT EXISTS "GateCutoffBenchmark" (
  "id" TEXT NOT NULL,
  "examYear" INTEGER NOT NULL,
  "stream" "GateStream" NOT NULL,
  "organizingInstitute" TEXT NOT NULL,
  "generalCutoff" DOUBLE PRECISION NOT NULL,
  "obcEwsCutoff" DOUBLE PRECISION NOT NULL,
  "scStPwdCutoff" DOUBLE PRECISION NOT NULL,
  "iitTargetMarks" DOUBLE PRECISION NOT NULL,
  "maxMarks" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "sourceLabel" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "isLatest" BOOLEAN NOT NULL DEFAULT true,
  "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "GateCutoffBenchmark_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GateCutoffBenchmark_examYear_stream_key"
  ON "GateCutoffBenchmark"("examYear", "stream");
CREATE INDEX IF NOT EXISTS "GateCutoffBenchmark_stream_isLatest_idx"
  ON "GateCutoffBenchmark"("stream", "isLatest");
