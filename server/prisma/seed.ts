/**
 * Replaces showcase/existing courses cleanly with 6 deeply populated courses
 * containing realistic materials, vector chunks, quizzes, multi-span study planners
 * (default 1-Month + 2-Week plans), starter Learn tracks, and auto-generated assignments.
 *
 * Run with:  npm run seed  (from monorepo root)
 *        or: npx prisma db seed  (from server/)
 */
import 'dotenv/config';
import {
  CourseVisibility,
  LessonUnitStatus,
  MaterialStatus,
  MaterialType,
  PrismaClient,
  QuizStatus,
  Role,
} from '@prisma/client';
import { embedDocuments } from '../src/lib/ai';
import {
  buildAlgorithmicBlueprint,
  normalizeGeneratedStudyPlan,
  PlanningContextMetrics,
} from '../src/lib/studyPlanner';
import { SEED_COURSES } from './seedCoursesData';

const prisma = new PrismaClient();

async function insertChunksWithOptionalEmbeddings(
  materialId: string,
  chunks: { content: string; page: number }[]
) {
  let embeddings: (number[] | null)[] = chunks.map(() => null);
  try {
    const vecs = await embedDocuments(chunks.map((c) => c.content));
    embeddings = vecs;
  } catch (err: any) {
    console.warn(
      `    ⚠ Embedding fallback (FTS active, vector skipped for ${materialId}): ${err?.message || 'error'}`
    );
  }

  for (let i = 0; i < chunks.length; i++) {
    const chk = chunks[i]!;
    const vec = embeddings[i];
    const chunkId = `seed_chk_${materialId}_${i}`;
    const metaJson = JSON.stringify({ page: chk.page });

    if (vec && vec.length === 768) {
      const vecStr = `[${vec.join(',')}]`;
      await prisma.$executeRaw`
        INSERT INTO "DocumentChunk" ("id", "materialId", "content", "chunkIndex", "metadata", "embedding", "createdAt")
        VALUES (${chunkId}, ${materialId}, ${chk.content}, ${i}, ${metaJson}::jsonb, ${vecStr}::vector, NOW())
      `;
    } else {
      await prisma.$executeRaw`
        INSERT INTO "DocumentChunk" ("id", "materialId", "content", "chunkIndex", "metadata", "createdAt")
        VALUES (${chunkId}, ${materialId}, ${chk.content}, ${i}, ${metaJson}::jsonb, NOW())
      `;
    }
  }
}

async function main() {
  console.log('🌱  Resetting courses & seeding 6 full showcase courses...');

  // 1. Delete all existing courses & stale background jobs (preserves User records!)
  await prisma.backgroundJob.deleteMany({});
  await prisma.course.deleteMany({});
  console.log('  ✔ Cleared existing courses and stale background jobs');

  // 2. Ensure core showcase instructor + demo student exist
  const instructor = await prisma.user.upsert({
    where: { clerkId: 'seed_user_instructor_01' },
    update: { name: 'Prof. Elena Vance', role: Role.INSTRUCTOR },
    create: {
      clerkId: 'seed_user_instructor_01',
      email: 'elena.vance@ailms.edu',
      name: 'Prof. Elena Vance',
      role: Role.INSTRUCTOR,
    },
  });

  await prisma.user.upsert({
    where: { clerkId: 'seed_user_student_01' },
    update: { name: 'Alex Rivera' },
    create: {
      clerkId: 'seed_user_student_01',
      email: 'alex.rivera@ailms.edu',
      name: 'Alex Rivera',
      role: Role.STUDENT,
    },
  });

  // Collect all real non-instructor users so they start enrolled in starter courses
  const learners = await prisma.user.findMany({
    where: { id: { not: instructor.id } },
    select: { id: true, name: true },
  });

  const seededIds: string[] = [];

  // 3. Build each complete course
  for (const def of SEED_COURSES) {
    const course = await prisma.course.create({
      data: {
        id: def.id,
        title: def.title,
        description: def.description,
        visibility: CourseVisibility.PUBLIC,
        inviteCode: def.inviteCode,
        ownerId: instructor.id,
      },
    });
    seededIds.push(course.id);

    // 3a. Materials + Searchable Chunks
    for (const mat of def.materials) {
      const fullTranscript = mat.chunks
        .map((c) => `--- Page ${c.page} ---\n\n${c.content}`)
        .join('\n\n');

      await prisma.material.create({
        data: {
          id: mat.id,
          courseId: course.id,
          uploaderId: instructor.id,
          name: mat.name,
          type: MaterialType.TXT,
          status: MaterialStatus.READY,
          storagePath: `seed/${course.id}/${mat.id}.txt`,
          mimeType: 'text/plain',
          size: Buffer.byteLength(fullTranscript, 'utf8'),
          summary: mat.summary,
          transcript: fullTranscript,
          totalChunks: mat.chunks.length,
          indexedChunks: mat.chunks.length,
        },
      });

      await insertChunksWithOptionalEmbeddings(mat.id, mat.chunks);
    }

    // 3b. Ready Practice Quizzes
    for (const qz of def.quizzes) {
      await prisma.quiz.create({
        data: {
          id: qz.id,
          courseId: course.id,
          title: qz.title,
          status: QuizStatus.READY,
          questions: qz.questions as any,
        },
      });
    }

    // 3c. Step-by-Step Learn Classroom Track & Units
    await prisma.curriculumTrack.create({
      data: {
        courseId: course.id,
        createdById: instructor.id,
        title: def.trackTitle,
        overview: def.trackOverview,
        sourceType: 'MATERIALS',
        level: 'INTERMEDIATE',
        units: {
          create: def.units.map((u, idx) => ({
            orderIndex: idx,
            moduleTitle: u.moduleTitle,
            title: u.title,
            estimatedMinutes: u.estimatedMinutes,
            learningObjectives: u.learningObjectives,
            searchQueries: u.searchQueries,
            status: u.generatedContent
              ? LessonUnitStatus.GENERATED
              : LessonUnitStatus.READY_TO_START,
            contentMarkdown: u.generatedContent?.contentMarkdown || null,
            subRecap: u.generatedContent?.subRecap || null,
            microCheck: (u.generatedContent?.microCheck as any) || null,
          })),
        },
      },
    });

    // 3d. Default Multi-Time-Span Study Plans (1-Month + 2-Week)
    const planningCtx: PlanningContextMetrics = {
      courseTitle: def.title,
      materialTopics: def.materials.map((m) => ({
        name: m.name.replace(/\.[^/.]+$/, ''),
        summarySnippet: m.summary,
        chunksCount: m.chunks.length * 4,
      })),
      lessonUnits: def.units.map((u) => ({
        title: u.title,
        moduleTitle: u.moduleTitle,
        estimatedMinutes: u.estimatedMinutes,
        completed: false,
      })),
      weakTopics: def.assignments[0]?.rubric.focusTopics.slice(0, 2) || [],
      assignmentGaps: [],
      averageQuizScore: null,
    };

    const oneMonthBlueprint = buildAlgorithmicBlueprint(planningCtx, {
      hoursPerWeek: 6,
      spanDays: 30,
      pacePreference: 'adaptive',
    });

    const twoWeekBlueprint = buildAlgorithmicBlueprint(planningCtx, {
      hoursPerWeek: 8,
      spanDays: 14,
      pacePreference: 'exam_focused',
    });

    const buildStages = (
      bp: typeof oneMonthBlueprint,
      prefix: string
    ) =>
      bp.slots.map((slot, sIdx) => ({
        id: slot.id,
        period: slot.period,
        phase: slot.phase,
        milestoneTag: slot.milestoneTag,
        topic: `${prefix}: ${slot.milestoneTag || `Stage ${sIdx + 1}`}`,
        focusSummary: slot.suggestedFocus,
        tasks: [
          slot.suggestedFocus,
          slot.phase === 'mock_exam'
            ? `Run a 25-question timed drill on ${def.title.split(':')[0]} in Quizzes and record weak tags`
            : slot.phase === 'revision'
              ? `Write a closed-notes summary of ${def.units[sIdx % def.units.length]!.title} and verify gaps in Reader`
              : `Work through ${def.units[sIdx % def.units.length]!.title} lesson unit and answer Micro-Checks`,
          slot.phase === 'final_review'
            ? 'Review flagged mistakes without heavy cramming before exam'
            : `Attempt or outline ${def.assignments[0]?.title || 'course assignment problem'}`,
        ],
        estimatedHours: slot.targetHours,
        dependsOn: slot.dependsOn,
      }));

    const oneMonthPlan = normalizeGeneratedStudyPlan(
      {
        title: `1-Month Mastery Roadmap — ${def.title.split(':')[0]}`,
        overview:
          'Balanced 30-day progression pairing core mastery with spaced recall cycles, targeted problem sets, and two timed mock assessments.',
        weeklySchedule: buildStages(oneMonthBlueprint, 'Mastery'),
        tips: [
          'Complete each Learn unit Micro-Check before moving to spaced recall stages.',
          'Review every incorrect mock-test question inside the built-in Material Reader.',
          'Submit assignments early to identify conceptual gaps and trigger a focused replan.',
        ],
      },
      oneMonthBlueprint
    );

    const twoWeekPlan = normalizeGeneratedStudyPlan(
      {
        title: `2-Week Exam Sprint — ${def.title.split(':')[0]}`,
        overview:
          'High-intensity 14-day schedule focusing on core essentials, rapid weak-spot drills, timed mock simulation, and final active recall.',
        weeklySchedule: buildStages(twoWeekBlueprint, 'Sprint'),
        tips: [
          'Test yourself before re-reading notes so recall gaps surface immediately.',
          'Reserve the final 24 hours strictly for light review and sleep.',
        ],
      },
      twoWeekBlueprint
    );

    // Store template multi-span plans under instructor (auto-cloned cleanly for any enrolled user/guest!)
    await prisma.studyPlan.createMany({
      data: [
        {
          studentId: instructor.id,
          courseId: course.id,
          spanKey: '1_month',
          label: '1-Month Mastery Plan',
          content: oneMonthPlan as any,
        },
        {
          studentId: instructor.id,
          courseId: course.id,
          spanKey: '2_week',
          label: '2-Week Focused Sprint',
          content: twoWeekPlan as any,
        },
      ],
    });

    // 3e. Course Template Assignments (status='ASSIGNED' awaiting student completion)
    for (const assign of def.assignments) {
      await prisma.assignment.create({
        data: {
          courseId: course.id,
          studentId: instructor.id,
          title: assign.title,
          prompt: assign.prompt,
          rubric: assign.rubric as any,
          status: 'ASSIGNED',
          content: '',
        },
      });
    }

    // 3f. Enroll all existing non-instructor users in starter courses (1..5), keeping course 6 open on Explore
    if (def.enrollDefaultUsers && learners.length > 0) {
      await prisma.enrollment.createMany({
        data: learners.map((u) => ({ userId: u.id, courseId: course.id })),
        skipDuplicates: true,
      });

      // Seed 1 sample completed quiz attempt on Course 1 & 2 for existing users so Dashboard telemetry shows real data
      if (def.id === 'seed_course_chem_01' || def.id === 'seed_course_econ_02') {
        const firstQuiz = def.quizzes[0]!;
        await prisma.quizAttempt.createMany({
          data: learners.map((u) => ({
            quizId: firstQuiz.id,
            studentId: u.id,
            answers: firstQuiz.questions.map((q, qIdx) =>
              qIdx === 2 ? (q.correctAnswer + 1) % q.options.length : q.correctAnswer
            ),
            score: 80,
            completedAt: new Date(),
          })),
        });
      }
    }

    console.log(
      `  ✔ Course seeded: "${course.title}" (${def.materials.length} materials, ${def.quizzes.length} quizzes, ${def.assignments.length} assignments, 1-month + 2-week planners)`
    );
  }

  console.log(`\n✅  Seed complete (${seededIds.length} rich courses live).`);
}

main()
  .catch((err) => {
    console.error('❌  Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
