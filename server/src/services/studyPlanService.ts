import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { AssignmentFeedback, generateStudyPlan, QuizQuestion } from '../lib/ai';
import {
  buildAlgorithmicBlueprint,
  normalizeGeneratedStudyPlan,
  PacePreference,
  PlanningContextMetrics,
} from '../lib/studyPlanner';

export interface CreateStudyPlanInput {
  hoursPerWeek: number;
  examDate?: string;
  spanDays?: number;
  spanKey?: string;
  label?: string;
  goal?: string;
  pacePreference?: PacePreference;
}

export interface ReplanFromEvaluationInput {
  assignmentId: string;
  targetDays?: number;
  hoursPerWeek?: number;
  pacePreference?: PacePreference;
}

function serializePlanRow(row: {
  id: string;
  courseId: string;
  studentId: string;
  spanKey: string;
  label: string;
  content: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    courseId: row.courseId,
    studentId: row.studentId,
    spanKey: row.spanKey,
    label: row.label,
    plan: row.content,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class StudyPlanService {
  private async gatherPlanningContext(courseId: string, userId: string) {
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
        take: 4,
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
        'Access denied: Must be enrolled or course owner to manage study plans'
      );
    }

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

    const weakTopics: string[] = [];
    const goodTopics: string[] = [];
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

    const assignmentGaps: string[] = [];
    for (const a of assignments) {
      if (typeof a.score === 'number' && a.score < 8) {
        assignmentGaps.push(`${a.title} (${a.score}/10)`);
      }
      if (a.aiFeedback) {
        try {
          const parsed = JSON.parse(a.aiFeedback) as Partial<AssignmentFeedback>;
          if (Array.isArray(parsed.weakTopics)) {
            weakTopics.push(...parsed.weakTopics);
          }
          if (Array.isArray(parsed.goodTopics)) {
            goodTopics.push(...parsed.goodTopics);
          }
        } catch {
          // ignore malformed JSON
        }
      }
    }

    const dedupedWeakTopics = Array.from(new Set(weakTopics)).slice(0, 10);
    const dedupedGoodTopics = Array.from(new Set(goodTopics)).slice(0, 6);
    const averageQuizScore =
      quizScoreCount > 0 ? quizScoreSum / quizScoreCount : null;

    const planningCtx: PlanningContextMetrics = {
      courseTitle: course.title,
      materialTopics: materialMetrics,
      lessonUnits,
      weakTopics: dedupedWeakTopics,
      assignmentGaps,
      averageQuizScore,
    };

    return {
      course,
      planningCtx,
      materialTopicStrings,
      pendingLessonTitles,
      dedupedWeakTopics,
      dedupedGoodTopics,
      assignmentGaps,
      averageQuizScore,
    };
  }

  /**
   * Generates a multi-span study plan (e.g. 1-Month, 2-Week, or custom deadline).
   * When spanKey matches an existing preset (`1_month`, `2_week`), replaces that preset cleanly;
   * otherwise creates a new saved plan so multiple time-span plans coexist cleanly.
   */
  public async createOrReplaceStudyPlan(
    courseId: string,
    userId: string,
    input: CreateStudyPlanInput
  ) {
    const {
      planningCtx,
      materialTopicStrings,
      pendingLessonTitles,
      dedupedWeakTopics,
      dedupedGoodTopics,
      assignmentGaps,
      averageQuizScore,
    } = await this.gatherPlanningContext(courseId, userId);

    const hoursPerWeek = Math.min(Math.max(input.hoursPerWeek || 6, 1), 60);
    const examDate = input.examDate?.trim() || undefined;
    const spanDays =
      typeof input.spanDays === 'number' && input.spanDays >= 2
        ? Math.round(input.spanDays)
        : undefined;
    const spanKey =
      input.spanKey?.trim() ||
      (spanDays === 14 ? '2_week' : spanDays === 30 ? '1_month' : 'custom');
    const label =
      input.label?.trim() ||
      (spanKey === '2_week'
        ? '2-Week Focused Sprint'
        : spanKey === '1_month'
          ? '1-Month Mastery Plan'
          : examDate
            ? `Target Plan (${examDate})`
            : 'Custom Study Roadmap');
    const pacePreference: PacePreference = input.pacePreference || 'adaptive';

    const blueprint = buildAlgorithmicBlueprint(planningCtx, {
      hoursPerWeek,
      examDate,
      spanDays,
      pacePreference,
    });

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
        goodTopics: dedupedGoodTopics,
        averageQuizScore,
      }
    );

    const planData = normalizeGeneratedStudyPlan(generatedPlan, blueprint);

    const existingSameSpan =
      spanKey !== 'custom' && spanKey !== 'evaluation_replan'
        ? await prisma.studyPlan.findFirst({
            where: { studentId: userId, courseId, spanKey },
          })
        : null;

    const saved = existingSameSpan
      ? await prisma.studyPlan.update({
          where: { id: existingSameSpan.id },
          data: {
            label,
            content: planData as any,
          },
        })
      : await prisma.studyPlan.create({
          data: {
            studentId: userId,
            courseId,
            spanKey,
            label,
            content: planData as any,
          },
        });

    return serializePlanRow(saved);
  }

  /**
   * Replans a student's study schedule directly from an evaluated assignment's
   * strengths, weaknesses, rubric score, and weak topic tags.
   */
  public async replanFromEvaluation(
    courseId: string,
    userId: string,
    input: ReplanFromEvaluationInput
  ) {
    const [ctxData, assignment] = await Promise.all([
      this.gatherPlanningContext(courseId, userId),
      prisma.assignment.findUnique({
        where: { id: input.assignmentId },
      }),
    ]);

    if (!assignment || assignment.courseId !== courseId || assignment.studentId !== userId) {
      throw new AppError(404, 'Evaluated assignment not found for this student');
    }

    let parsedFeedback: Partial<AssignmentFeedback> = {};
    if (assignment.aiFeedback) {
      try {
        parsedFeedback = JSON.parse(assignment.aiFeedback) as Partial<AssignmentFeedback>;
      } catch {
        // non-fatal
      }
    }

    const evalWeakTopics = Array.isArray(parsedFeedback.weakTopics) && parsedFeedback.weakTopics.length > 0
      ? parsedFeedback.weakTopics
      : parsedFeedback.weaknesses?.slice(0, 4) || ctxData.dedupedWeakTopics;
    const evalGoodTopics = Array.isArray(parsedFeedback.goodTopics) && parsedFeedback.goodTopics.length > 0
      ? parsedFeedback.goodTopics
      : parsedFeedback.strengths?.slice(0, 3) || [];

    const scoreNum = typeof assignment.score === 'number' ? assignment.score : 5;
    const targetDays =
      typeof input.targetDays === 'number' && input.targetDays >= 5
        ? Math.min(90, Math.round(input.targetDays))
        : scoreNum < 6
          ? 14
          : 21;
    const hoursPerWeek = Math.min(Math.max(input.hoursPerWeek || 7, 2), 60);
    const pacePreference: PacePreference = input.pacePreference || 'revision_heavy';

    const combinedWeak = Array.from(
      new Set([...evalWeakTopics, ...ctxData.dedupedWeakTopics])
    ).slice(0, 10);

    const blueprint = buildAlgorithmicBlueprint(ctxData.planningCtx, {
      hoursPerWeek,
      spanDays: targetDays,
      pacePreference,
      evaluationContext: {
        assignmentTitle: assignment.title,
        score: scoreNum,
        weakTopics: evalWeakTopics,
        goodTopics: evalGoodTopics,
      },
    });

    const goalText = `Remediate gaps from "${assignment.title}" (scored ${scoreNum}/10): prioritize ${evalWeakTopics.join(', ') || 'missing concepts'}; keep strong areas (${evalGoodTopics.join(', ') || 'core strengths'}) as brief verification.`;

    const generatedPlan = await generateStudyPlan(
      ctxData.materialTopicStrings,
      combinedWeak,
      {
        hoursPerWeek,
        goal: goalText,
        blueprint,
        pendingLessonTitles: ctxData.pendingLessonTitles,
        assignmentGaps: [
          `${assignment.title} (${scoreNum}/10): ${(parsedFeedback.weaknesses || []).join('; ')}`,
        ],
        goodTopics: evalGoodTopics,
        averageQuizScore: ctxData.averageQuizScore,
      }
    );

    const planData = normalizeGeneratedStudyPlan(generatedPlan, blueprint);
    const shortTitle =
      assignment.title.length > 26
        ? `${assignment.title.slice(0, 26)}...`
        : assignment.title;

    const saved = await prisma.studyPlan.create({
      data: {
        studentId: userId,
        courseId,
        spanKey: 'evaluation_replan',
        label: `Replan (${targetDays}d): ${shortTitle}`,
        content: planData as any,
      },
    });

    return serializePlanRow(saved);
  }

  /**
   * Lists all multi-time-span study plans for a student in a course.
   * Automatically clones owner starter multi-span plans (`1_month`, `2_week`) if student has none yet.
   */
  public async listStudyPlans(courseId: string, userId: string) {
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

    let plans = await prisma.studyPlan.findMany({
      where: { studentId: userId, courseId },
      orderBy: [{ createdAt: 'asc' }],
    });

    // Clone course starter plans (e.g. 1-Month + 2-Week defaults) for newly enrolled learners/guests
    if (plans.length === 0 && course.ownerId !== userId) {
      const ownerPlans = await prisma.studyPlan.findMany({
        where: { studentId: course.ownerId, courseId },
        orderBy: [{ createdAt: 'asc' }],
      });

      if (ownerPlans.length > 0) {
        const cloned = await Promise.all(
          ownerPlans.map((tpl) => {
            const raw = (tpl.content || {}) as Record<string, any>;
            const resetSchedule = Array.isArray(raw.weeklySchedule)
              ? raw.weeklySchedule.map((item: any) => ({
                  ...item,
                  completedTasks: Array.isArray(item.tasks)
                    ? item.tasks.map(() => false)
                    : [],
                }))
              : [];

            return prisma.studyPlan.create({
              data: {
                studentId: userId,
                courseId,
                spanKey: tpl.spanKey,
                label: tpl.label,
                content: { ...raw, weeklySchedule: resetSchedule } as any,
              },
            });
          })
        );
        plans = cloned;
      }
    }

    return plans.map(serializePlanRow);
  }

  /**
   * Backwards-compatible single-plan getter returning the primary active plan
   */
  public async getStudyPlan(courseId: string, userId: string) {
    const all = await this.listStudyPlans(courseId, userId);
    if (all.length === 0) return null;
    return all[all.length - 1]!;
  }

  /**
   * Persists interactive checkbox completion on a single study plan task
   */
  public async toggleScheduleTask(
    courseId: string,
    userId: string,
    input: {
      planId?: string;
      scheduleIndex: number;
      taskIndex: number;
      completed: boolean;
    }
  ) {
    const existing = input.planId
      ? await prisma.studyPlan.findFirst({
          where: { id: input.planId, studentId: userId, courseId },
        })
      : await prisma.studyPlan.findFirst({
          where: { studentId: userId, courseId },
          orderBy: { updatedAt: 'desc' },
        });

    if (!existing) {
      throw new AppError(404, 'Study plan not found');
    }

    const planContent = (existing.content || {}) as Record<string, any>;
    const schedule = Array.isArray(planContent.weeklySchedule)
      ? [...planContent.weeklySchedule]
      : [];

    const item = schedule[input.scheduleIndex];
    if (
      !item ||
      !Array.isArray(item.tasks) ||
      input.taskIndex < 0 ||
      input.taskIndex >= item.tasks.length
    ) {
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

    return serializePlanRow(saved);
  }

  public async deleteStudyPlan(courseId: string, planId: string, userId: string) {
    const existing = await prisma.studyPlan.findUnique({
      where: { id: planId },
    });

    if (!existing || existing.courseId !== courseId || existing.studentId !== userId) {
      throw new AppError(404, 'Study plan not found');
    }

    await prisma.studyPlan.delete({ where: { id: planId } });
    return { success: true, message: 'Study plan deleted' };
  }
}

export const studyPlanService = new StudyPlanService();
