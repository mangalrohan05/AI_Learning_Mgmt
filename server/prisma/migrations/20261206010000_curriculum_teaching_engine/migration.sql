-- CreateEnums
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CurriculumSourceType') THEN
    CREATE TYPE "CurriculumSourceType" AS ENUM ('SYLLABUS', 'TOPIC', 'MATERIALS', 'HYBRID');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TeachingLevel') THEN
    CREATE TYPE "TeachingLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXAM_PREP');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'LessonUnitStatus') THEN
    CREATE TYPE "LessonUnitStatus" AS ENUM ('READY_TO_START', 'GENERATING', 'GENERATED', 'FAILED');
  END IF;
END $$;

-- CreateTable CurriculumTrack
CREATE TABLE IF NOT EXISTS "CurriculumTrack" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "overview" TEXT,
  "sourceType" "CurriculumSourceType" NOT NULL DEFAULT 'TOPIC',
  "sourceInput" TEXT,
  "level" "TeachingLevel" NOT NULL DEFAULT 'INTERMEDIATE',
  "rollingState" JSONB NOT NULL DEFAULT '{"coveredConcepts":[],"weakAreas":[]}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CurriculumTrack_pkey" PRIMARY KEY ("id")
);

-- CreateTable LessonUnit
CREATE TABLE IF NOT EXISTS "LessonUnit" (
  "id" TEXT NOT NULL,
  "trackId" TEXT NOT NULL,
  "orderIndex" INTEGER NOT NULL,
  "moduleTitle" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "estimatedMinutes" INTEGER NOT NULL DEFAULT 15,
  "learningObjectives" JSONB NOT NULL DEFAULT '[]',
  "searchQueries" JSONB NOT NULL DEFAULT '[]',
  "status" "LessonUnitStatus" NOT NULL DEFAULT 'READY_TO_START',
  "contentMarkdown" TEXT,
  "subRecap" TEXT,
  "microCheck" JSONB,
  "citations" JSONB,
  "deepDives" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LessonUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable LessonProgress
CREATE TABLE IF NOT EXISTS "LessonProgress" (
  "id" TEXT NOT NULL,
  "lessonUnitId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "completed" BOOLEAN NOT NULL DEFAULT false,
  "microCheckScore" DOUBLE PRECISION,
  "answers" JSONB,
  "weakConcepts" JSONB,
  "lastAccessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LessonProgress_pkey" PRIMARY KEY ("id")
);

-- Indexes & Foreign Keys
CREATE INDEX IF NOT EXISTS "CurriculumTrack_courseId_idx" ON "CurriculumTrack"("courseId");
CREATE INDEX IF NOT EXISTS "CurriculumTrack_createdById_idx" ON "CurriculumTrack"("createdById");
CREATE INDEX IF NOT EXISTS "LessonUnit_trackId_orderIndex_idx" ON "LessonUnit"("trackId", "orderIndex");
CREATE UNIQUE INDEX IF NOT EXISTS "LessonProgress_lessonUnitId_studentId_key" ON "LessonProgress"("lessonUnitId", "studentId");
CREATE INDEX IF NOT EXISTS "LessonProgress_studentId_idx" ON "LessonProgress"("studentId");
CREATE INDEX IF NOT EXISTS "LessonProgress_lessonUnitId_idx" ON "LessonProgress"("lessonUnitId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CurriculumTrack_courseId_fkey') THEN
    ALTER TABLE "CurriculumTrack" ADD CONSTRAINT "CurriculumTrack_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CurriculumTrack_createdById_fkey') THEN
    ALTER TABLE "CurriculumTrack" ADD CONSTRAINT "CurriculumTrack_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonUnit_trackId_fkey') THEN
    ALTER TABLE "LessonUnit" ADD CONSTRAINT "LessonUnit_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "CurriculumTrack"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonProgress_lessonUnitId_fkey') THEN
    ALTER TABLE "LessonProgress" ADD CONSTRAINT "LessonProgress_lessonUnitId_fkey" FOREIGN KEY ("lessonUnitId") REFERENCES "LessonUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonProgress_studentId_fkey') THEN
    ALTER TABLE "LessonProgress" ADD CONSTRAINT "LessonProgress_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
