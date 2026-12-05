-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CourseUploadPolicy') THEN
    CREATE TYPE "CourseUploadPolicy" AS ENUM ('OWNER_ONLY', 'COLLABORATIVE');
  END IF;
END $$;

-- AlterTable
ALTER TABLE "Course"
ADD COLUMN IF NOT EXISTS "uploadPolicy" "CourseUploadPolicy" NOT NULL DEFAULT 'COLLABORATIVE';
