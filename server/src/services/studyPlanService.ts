import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { generateStudyPlan, QuizQuestion } from '../lib/ai';
import {
  buildAlgorithmicBlueprint,
  normalizeGeneratedStudyPlan,
  PacePreference,
  PlanningContextMetrics,
} from '../lib/studyPlanner';

export interface CreateStudyPlanInput {
  hoursPerWeek: number;
  examDate?: string;
  goal?: string;
  pacePreference?: PacePreference;
}

export class StudyPlanService {
  /**
   * Generates or replaces a personalized, algorithmically calibrated study plan
   * integrating course materials, curriculum progress, quiz gaps, and spaced repetition.
   */
  public async createOrReplaceStudyPlan(
    courseId: string,
    userId: string,
    input: CreateStudyPlanInput
  ) {
    // 1. Verify course, membership, materials, and curriculum tracks in parallel
    const [course, tracks, attempts, assignments] = await Promise.all([
      prisma.course.findUnique({
        where: { id: courseId },
        include: {
          enrollments: { where: { userId } },
          materials: {
            select: {
              id: true,
              name: true,
              summary: true,
              status: true,
              totalChunks: true,
            },
          },
        },
      }),
      prisma.curriculumTrack.findMany({
        where: { courseId },
        include: {
          units: {
            orderBy: { orderIndex: 'asc' },
            include: {
              progress: {
                where: { studentId: userId },
                select: { completed: true, weakConcepts: true },
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 2,
      }),
      prisma.quizAttempt.findMany({
        where: {
          studentId: userId,
          quiz: { courseId },
        },
        include: {
          quiz: { select: { questions: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.assignment.findMany({
        where: {
          courseId,
          studentId: userId,
          score: { not: null },
        },
        select: { title: true, score: true, aiFeedback: true },
        orderBy: { createdAt: 'desc' },
        take: 3,
      }),
    ]);

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    const isOwner = course.ownerId === userId;
    const isEnrolled = course.enrollments.length > 0;
    if (!isOwner && !isEnrolled) {
      throw new AppError(
        403,
        'Access denied: Must be enrolled or course owner to create a study plan'
      );
    }

    // 2. Collect material topics with summary & size metadata
    const readyMaterials = course.materials.filter((m) => m.status === 'READY');
    const materialMetrics = readyMaterials.map((m) => {
      const cleanName = m.name.replace(/\.[^/.]+$/, '');
      return {
        name: cleanName,
        summarySnippet: m.summary ? m.summary.slice(0, 180) : undefined,
        chunksCount: m.totalChunks || undefined,
      };
    });
    const materialTopicStrings = materialMetrics.map((m) =>
      m.summarySnippet ? `${m.name}: ${m.summarySnippet}...` : m.name
    );

    // 3. Collect curriculum lesson units & micro-check weak concepts
    const lessonUnits = tracks.flatMap((t) =>
      t.units.map((u) => {
        const prog = u.progress[0];
        return {
          title: u.title,
          moduleTitle: u.moduleTitle,
          estimatedMinutes: u.estimatedMinutes || 20,
          completed: Boolean(prog?.completed),
          weakConcepts: Array.isArray(prog?.weakConcepts)
            ? (prog.weakConcepts as string[])
            : [],
        };
      })
    );
    const pendingLessonTitles = lessonUnits
      .filter((u) => !u.completed)
      .map((u) => `${u.moduleTitle}: ${u.title}`);

    // 4. Collect weak topics from quiz attempts + lesson micro-checks
    const weakTopics: string[] = [];
    let quizScoreSum = 0;
    let quizScoreCount = 0;
    for (const att of attempts) {
      if (typeof att.score === 'number') {
        quizScoreSum += att.score;
        quizScoreCount += 1;
      }
      const questions = (att.quiz.questions as unknown as QuizQuestion[]) || [];
      const answers = (att.answers as number[]) || [];
      questions.forEach((q, i) => {
        if (answers[i] !== undefined && answers[i] !== q.correctAnswer) {
          weakTopics.push(q.question.slice(0, 110));
        }
      });
    }
    for (const u of lessonUnits) {
      for (const wc of u.weakConcepts) {
        if (wc) weakTopics.push(String(wc));
      }
    }
    const dedupedWeakTopics = Array.from(new Set(weakTopics)).slice(0, 8);
    const averageQuizScore =
      quizScoreCount > 0 ? quizScoreSum / quizScoreCount : null;

    // 5. Collect assignment gaps where score < 8/10
    const assignmentGaps = assignments
      .filter((a) => typeof a.score === 'number' && a.score < 8)
      .map((a) => `${a.title} (${a.score}/10)`);

    const hoursPerWeek = Math.min(Math.max(input.hoursPerWeek || 6, 1), 60);
    const examDate = input.examDate?.trim() || undefined;
    const pacePreference: PacePreference = input.pacePreference || 'adaptive';

    // 6. Compute algorithmic horizon blueprint (learn / practice / spaced revision / mock exams)
    const planningCtx: PlanningContextMetrics = {
      courseTitle: course.title,
      materialTopics: materialMetrics,
      lessonUnits,
      weakTopics: dedupedWeakTopics,
      assignmentGaps,
      averageQuizScore,
    };

    const blueprint = buildAlgorithmicBlueprint(planningCtx, {
      hoursPerWeek,
      examDate,
      pacePreference,
    });

    // 7. Generate rich structured schedule via Gemini guided by the algorithmic blueprint
    const generatedPlan = await generateStudyPlan(
      materialTopicStrings,
      dedupedWeakTopics,
      {
        hoursPerWeek,
        examDate,
        goal: input.goal?.trim() || undefined,
        blueprint,
        pendingLessonTitles,
        assignmentGaps,
        averageQuizScore,
      }
    );

    // 8. Normalize stages, initialize interactive checkboxes, phase metadata & DAG links
    const planData = normalizeGeneratedStudyPlan(generatedPlan, blueprint);

    // 9. Store / Upsert as StudyPlan (one per user per course)
    const studyPlan = await prisma.studyPlan.upsert({
      where: {
        studentId_courseId: {
          studentId: userId,
          courseId,
        },
      },
      update: {
        content: planData as any,
      },
      create: {
        studentId: userId,
        courseId,
        content: planData as any,
      },
    });

    return {
      id: studyPlan.id,
      courseId: studyPlan.courseId,
      studentId: studyPlan.studentId,
      plan: planData,
      updatedAt: studyPlan.updatedAt,
    };
  }

  /**
   * Retrieves the current study plan for a student in a course
   */
  public async getStudyPlan(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        enrollments: { where: { userId } },
      },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    const isOwner = course.ownerId === userId;
    const isEnrolled = course.enrollments.length > 0;
    if (!isOwner && !isEnrolled) {
      throw new AppError(
        403,
        'Access denied: Must be enrolled or course owner to view the study plan'
      );
    }

    const studyPlan = await prisma.studyPlan.findUnique({
      where: {
        studentId_courseId: {
          studentId: userId,
          courseId,
        },
      },
    });

    if (!studyPlan) {
      return null;
    }

    return {
      id: studyPlan.id,
      courseId: studyPlan.courseId,
      studentId: studyPlan.studentId,
      plan: studyPlan.content,
      updatedAt: studyPlan.updatedAt,
    };
  }

  /**
   * Persists interactive checkbox completion on a single study plan task
   */
  public async toggleScheduleTask(
    courseId: string,
    userId: string,
    input: { scheduleIndex: number; taskIndex: number; completed: boolean }
  ) {
    const existing = await prisma.studyPlan.findUnique({
      where: {
        studentId_courseId: {
          studentId: userId,
          courseId,
        },
      },
    });

    if (!existing) {
      throw new AppError(404, 'Study plan not found');
    }

    const planContent = (existing.content || {}) as Record<string, any>;
    const schedule = Array.isArray(planContent.weeklySchedule)
      ? [...planContent.weeklySchedule]
      : [];

    const item = schedule[input.scheduleIndex];
    if (!item || !Array.isArray(item.tasks) || input.taskIndex < 0 || input.taskIndex >= item.tasks.length) {
      throw new AppError(400, 'Invalid schedule or task index');
    }

    const prevCompleted: boolean[] = Array.isArray(item.completedTasks)
      ? [...item.completedTasks]
      : item.tasks.map(() => false);
    while (prevCompleted.length < item.tasks.length) {
      prevCompleted.push(false);
    }
    prevCompleted[input.taskIndex] = Boolean(input.completed);

    schedule[input.scheduleIndex] = {
      ...item,
      completedTasks: prevCompleted,
    };

    const updatedPlan = {
      ...planContent,
      weeklySchedule: schedule,
    };

    const saved = await prisma.studyPlan.update({
      where: { id: existing.id },
      data: { content: updatedPlan as any },
    });

    return {
      id: saved.id,
      courseId: saved.courseId,
      studentId: saved.studentId,
      plan: saved.content,
      updatedAt: saved.updatedAt,
    };
  }
}

export const studyPlanService = new StudyPlanService();
