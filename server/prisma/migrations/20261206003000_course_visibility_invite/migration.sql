-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CourseVisibility') THEN
    CREATE TYPE "CourseVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
  END IF;
END $$;

-- AlterTable Course: Add visibility & inviteCode
ALTER TABLE "Course"
ADD COLUMN IF NOT EXISTS "visibility" "CourseVisibility" NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN IF NOT EXISTS "inviteCode" TEXT;

-- Backfill unique invite codes for existing courses
UPDATE "Course"
SET "inviteCode" = UPPER(SUBSTRING(MD5(id || clock_timestamp()::text || random()::text), 1, 8))
WHERE "inviteCode" IS NULL;

-- Preserve seeded demo courses as PUBLIC so Explore continues to work out of the box
UPDATE "Course"
SET "visibility" = 'PUBLIC'
WHERE "id" IN ('seed_course_ml_01', 'seed_course_ds_01');

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Course_inviteCode_key" ON "Course"("inviteCode");
CREATE INDEX IF NOT EXISTS "Course_visibility_idx" ON "Course"("visibility");
