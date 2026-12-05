import { prisma } from '../lib/prisma';

export class ProgressService {
  /**
   * Calculates comprehensive student learning analytics and progress statistics
   */
  public async getUserProgress(userId: string) {
    // 1. Fetch courses owned and enrolled
    const [ownedCourses, enrollments, materialsUploaded, quizzesAttempted, assignmentsEvaluated] =
      await Promise.all([
        prisma.course.findMany({
          where: { ownerId: userId },
          select: {
            id: true,
            title: true,
            description: true,
            _count: { select: { materials: true, quizzes: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.enrollment.findMany({
          where: { userId },
          select: {
            course: {
              select: {
                id: true,
                title: true,
                description: true,
                _count: { select: { materials: true, quizzes: true } },
              },
            },
          },
          orderBy: { enrolledAt: 'desc' },
        }),
        prisma.material.count({
          where: { uploaderId: userId },
        }),
        prisma.quizAttempt.count({
          where: { studentId: userId },
        }),
        prisma.assignment.count({
          where: { studentId: userId },
        }),
      ]);

    // Consolidate unique active courses
    const courseMetaMap = new Map<
      string,
      {
        id: string;
        title: string;
        description: string | null;
        isOwner: boolean;
        materialsCount: number;
        quizzesCount: number;
      }
    >();

    ownedCourses.forEach((c) =>
      courseMetaMap.set(c.id, {
        id: c.id,
        title: c.title,
        description: c.description,
        isOwner: true,
        materialsCount: c._count.materials,
        quizzesCount: c._count.quizzes,
      })
    );
    enrollments.forEach((e) => {
      if (!courseMetaMap.has(e.course.id)) {
        courseMetaMap.set(e.course.id, {
          id: e.course.id,
          title: e.course.title,
          description: e.course.description,
          isOwner: false,
          materialsCount: e.course._count.materials,
          quizzesCount: e.course._count.quizzes,
        });
      }
    });

    // 2. Compute average quiz score
    const avgResult = await prisma.quizAttempt.aggregate({
      where: { studentId: userId, score: { not: null } },
      _avg: { score: true },
    });
    const averageQuizScore = avgResult._avg.score
      ? Math.round(avgResult._avg.score * 10) / 10
      : 0;

    // 3. Fetch last 10 quiz scores
    const recentAttempts = await prisma.quizAttempt.findMany({
      where: { studentId: userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        quiz: {
          select: {
            title: true,
            course: { select: { title: true } },
          },
        },
      },
    });

    const recentScores = recentAttempts
      .slice()
      .reverse()
      .map((att) => {
        const cleanTitle = att.quiz.title.trim();
        return {
          id: att.id,
          name: cleanTitle.length > 18 ? `${cleanTitle.slice(0, 17)}…` : cleanTitle,
          quizTitle: att.quiz.title,
          courseTitle: att.quiz.course.title,
          score: att.score ?? 0,
          date: att.createdAt.toISOString().slice(0, 10),
        };
      });

    // 4. Per-course completion calculation using batched queries (eliminates N+1)
    const courseIds = Array.from(courseMetaMap.keys());
    const completedQuizIdsByCourse = new Map<string, Set<string>>();
    const assignmentsCountByCourse = new Map<string, number>();

    if (courseIds.length > 0) {
      const [attemptedRows, assignmentGroups] = await Promise.all([
        prisma.quizAttempt.findMany({
          where: {
            studentId: userId,
            quiz: { courseId: { in: courseIds } },
          },
          select: {
            quizId: true,
            quiz: { select: { courseId: true } },
          },
          distinct: ['quizId'],
        }),
        prisma.assignment.groupBy({
          by: ['courseId'],
          where: {
            studentId: userId,
            courseId: { in: courseIds },
          },
          _count: { _all: true },
        }),
      ]);

      for (const row of attemptedRows) {
        const cid = row.quiz.courseId;
        let quizSet = completedQuizIdsByCourse.get(cid);
        if (!quizSet) {
          quizSet = new Set<string>();
          completedQuizIdsByCourse.set(cid, quizSet);
        }
        quizSet.add(row.quizId);
      }

      for (const grp of assignmentGroups) {
        assignmentsCountByCourse.set(grp.courseId, grp._count._all);
      }
    }

    const courseCompletionList = Array.from(courseMetaMap.values()).map((meta) => {
      const totalQuizzes = meta.quizzesCount;
      const completedQuizzes = completedQuizIdsByCourse.get(meta.id)?.size ?? 0;
      const assignmentsCount = assignmentsCountByCourse.get(meta.id) ?? 0;
      const completionRate =
        totalQuizzes === 0
          ? 0
          : Math.min(Math.round((completedQuizzes / totalQuizzes) * 100), 100);

      return {
        courseId: meta.id,
        courseTitle: meta.title,
        totalQuizzes,
        completedQuizzes,
        materialsCount: meta.materialsCount,
        assignmentsCount,
        completionPercentage: completionRate,
      };
    });

    return {
      counts: {
        courses: courseMetaMap.size,
        materialsUploaded,
        quizzesAttempted,
        assignmentsEvaluated,
      },
      averageQuizScore,
      recentScores,
      recentCourses: Array.from(courseMetaMap.values()),
      courseProgress: courseCompletionList,
    };
  }
}

export const progressService = new ProgressService();
