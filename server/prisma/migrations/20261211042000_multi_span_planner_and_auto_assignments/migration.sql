-- Allow multi-time-span study plans per student & course (e.g. 1-Month + 2-Week + Replans)
ALTER TABLE "StudyPlan"
  ADD COLUMN IF NOT EXISTS "spanKey" TEXT NOT NULL DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS "label" TEXT NOT NULL DEFAULT 'Study Roadmap';

DROP INDEX IF EXISTS "StudyPlan_studentId_courseId_key";
CREATE INDEX IF NOT EXISTS "StudyPlan_studentId_courseId_idx" ON "StudyPlan"("studentId", "courseId");

-- Add auto-generated assignment prompt, rubric, status lifecycle, and submission timestamp
ALTER TABLE "Assignment"
  ADD COLUMN IF NOT EXISTS "prompt" TEXT,
  ADD COLUMN IF NOT EXISTS "rubric" JSONB,
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'GRADED',
  ADD COLUMN IF NOT EXISTS "submittedAt" TIMESTAMP(3);

ALTER TABLE "Assignment"
  ALTER COLUMN "content" SET DEFAULT '';
