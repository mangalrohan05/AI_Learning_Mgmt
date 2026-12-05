import { JobStatus, JobType, MaterialStatus, QuizStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';

interface ClaimedJobRow {
  id: string;
  type: JobType;
  entityId: string;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
}

class DurableJobQueue {
  private pollTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private stopped = false;

  public start() {
    this.stopped = false;
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      this.kick().catch(() => {});
    }, 15000);
    this.pollTimer.unref();
    this.kick().catch(() => {});
  }

  public stop() {
    this.stopped = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public async enqueue(type: JobType, entityId: string, payload: Record<string, unknown> = {}) {
    const job = await prisma.backgroundJob.create({
      data: {
        type,
        entityId,
        payload: payload as any,
        status: JobStatus.PENDING,
      },
    });
    setImmediate(() => {
      this.kick().catch(() => {});
    });
    return job;
  }

  private async claimNextJob(): Promise<ClaimedJobRow | null> {
    const rows = await prisma.$queryRaw<ClaimedJobRow[]>`
      UPDATE "BackgroundJob"
      SET "status" = 'RUNNING',
          "lockedAt" = NOW(),
          "attempts" = "attempts" + 1,
          "updatedAt" = NOW()
      WHERE id = (
        SELECT id
        FROM "BackgroundJob"
        WHERE "status" = 'PENDING'
          AND "runAt" <= NOW()
        ORDER BY "runAt" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, type, "entityId", payload, attempts, "maxAttempts"`;
    return rows[0] || null;
  }

  public async kick(): Promise<void> {
    if (this.isProcessing || this.stopped) return;
    this.isProcessing = true;

    try {
      while (!this.stopped) {
        const job = await this.claimNextJob();
        if (!job) break;
        await this.executeJob(job);
      }
    } catch (err: any) {
      console.error('[JobQueue] Worker loop error:', err?.message || err);
    } finally {
      this.isProcessing = false;
    }
  }

  private async executeJob(job: ClaimedJobRow) {
    try {
      if (job.type === JobType.PROCESS_MATERIAL) {
        const { processingService } = await import('./processingService');
        await processingService.processMaterial(job.entityId);
      } else if (job.type === JobType.GENERATE_QUIZ) {
        const { quizService } = await import('./quizService');
        const payload = (job.payload || {}) as {
          courseId: string;
          materialId?: string;
          numQuestions: number;
          difficulty?: 'easy' | 'medium' | 'hard';
          topic?: string;
        };
        // Wait: while retries remain, don't permanently fail the Quiz row prematurely
        await quizService.completeQuizGenerationJob(
          job.entityId,
          payload,
          job.attempts >= job.maxAttempts
        );
      }

      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: { status: JobStatus.COMPLETED, lockedAt: null, lastError: null },
      });
    } catch (err: any) {
      const errorMessage = String(err?.message || 'Background job failed');
      const canRetry = job.attempts < job.maxAttempts;

      if (canRetry) {
        const delayMs = 10000 * job.attempts;
        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: JobStatus.PENDING,
            lockedAt: null,
            lastError: errorMessage,
            runAt: new Date(Date.now() + delayMs),
          },
        });
        // Keep entity in PENDING/GENERATING while retry is scheduled
        if (job.type === JobType.PROCESS_MATERIAL) {
          await prisma.material
            .update({
              where: { id: job.entityId },
              data: { status: MaterialStatus.PENDING, failureReason: null },
            })
            .catch(() => {});
        }
      } else {
        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: JobStatus.FAILED,
            lockedAt: null,
            lastError: errorMessage,
          },
        });
        if (job.type === JobType.GENERATE_QUIZ) {
          await prisma.quiz
            .update({
              where: { id: job.entityId },
              data: { status: QuizStatus.FAILED, errorMessage },
            })
            .catch(() => {});
        } else if (job.type === JobType.PROCESS_MATERIAL) {
          await prisma.material
            .update({
              where: { id: job.entityId },
              data: { status: MaterialStatus.FAILED, failureReason: errorMessage },
            })
            .catch(() => {});
        }
      }
    }
  }
}

export const jobQueue = new DurableJobQueue();
