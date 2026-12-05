import { JobStatus, QuizStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';

/**
 * Startup recovery:
 * 1. Reset stale RUNNING BackgroundJob locks (>5 mins) back to PENDING for worker retry.
 * 2. Mark orphaned PENDING materials (>10 mins) as FAILED when no active job exists.
 * 3. Mark orphaned GENERATING quizzes (>10 mins) as FAILED when no active job exists.
 */
export async function recoverStalePendingMaterials(): Promise<void> {
  try {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    const resetJobs = await prisma.backgroundJob.updateMany({
      where: {
        status: JobStatus.RUNNING,
        lockedAt: { lt: fiveMinutesAgo },
      },
      data: {
        status: JobStatus.PENDING,
        lockedAt: null,
      },
    });

    if (resetJobs.count > 0) {
      console.log(
        `[Startup Recovery] Re-queued ${resetJobs.count} stale RUNNING background job(s).`
      );
    }

    const activeJobs = await prisma.backgroundJob.findMany({
      where: { status: { in: [JobStatus.PENDING, JobStatus.RUNNING] } },
      select: { entityId: true, type: true },
    });

    const activeMaterialIds = activeJobs
      .filter((j) => j.type === 'PROCESS_MATERIAL')
      .map((j) => j.entityId);
    const activeQuizIds = activeJobs
      .filter((j) => j.type === 'GENERATE_QUIZ')
      .map((j) => j.entityId);

    const matResult = await prisma.material.updateMany({
      where: {
        status: 'PENDING',
        updatedAt: { lt: tenMinutesAgo },
        ...(activeMaterialIds.length > 0 ? { id: { notIn: activeMaterialIds } } : {}),
      },
      data: {
        status: 'FAILED',
        failureReason: 'Processing was interrupted',
      },
    });

    if (matResult.count > 0) {
      console.log(
        `[Startup Recovery] Marked ${matResult.count} stale PENDING material(s) as FAILED.`
      );
    }

    const quizResult = await prisma.quiz.updateMany({
      where: {
        status: QuizStatus.GENERATING,
        updatedAt: { lt: tenMinutesAgo },
        ...(activeQuizIds.length > 0 ? { id: { notIn: activeQuizIds } } : {}),
      },
      data: {
        status: QuizStatus.FAILED,
        errorMessage: 'Quiz generation was interrupted',
      },
    });

    if (quizResult.count > 0) {
      console.log(
        `[Startup Recovery] Marked ${quizResult.count} stale GENERATING quiz(zes) as FAILED.`
      );
    }
  } catch (err: any) {
    console.error('[Startup Recovery] Failed to recover stale jobs:', err.message);
  }
}
