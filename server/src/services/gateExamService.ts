import { CourseVisibility, GateAttemptStatus, GateTestMode } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import {
  GateQuestionTypeValue,
  GateStreamValue,
  GateTestModeValue,
  PaletteState,
} from '../lib/gateConstants';
import {
  DrawnGateSection,
  GateResponseEntry,
  normalizeSelectedIndices,
  parseNatNumber,
  scoreGateAttempt,
} from '../lib/gateScoring';
import {
  formatGateAssessmentDownload,
  buildGateStudyMaterialContent,
  GateExportFormat,
  GateShareScope,
} from '../lib/gateExport';
import { gateBankService } from './gateBankService';
import { gateCutoffService } from './gateCutoffService';
import { courseService } from './courseService';
import { materialService } from './materialService';
import { jobQueue } from './jobQueue';

const MAX_VIOLATION_WARNINGS = 2; // 3rd violation triggers automatic submission

export interface StartGateAttemptInput {
  stream: GateStreamValue;
  mode?: GateTestModeValue;
  targetSubject?: string;
  targetPaperCode?: string;
  questionTypeFilter?: GateQuestionTypeValue | 'ALL';
  unseenFirst?: boolean;
  resumeExisting?: boolean;
}

export class GateExamService {
  private getRemainingSeconds(attempt: {
    status: string;
    expiresAt: Date;
  }): number {
    if (attempt.status !== 'IN_PROGRESS') return 0;
    return Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000));
  }

  private async collectSeenQuestionIds(userId: string): Promise<Set<string>> {
    const past = await prisma.gateTestAttempt.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { drawnPaperSnapshot: true },
    });
    const seen = new Set<string>();
    for (const row of past) {
      const sections = (row.drawnPaperSnapshot as unknown as DrawnGateSection[]) || [];
      for (const sec of sections) {
        for (const qid of sec.questionIds || []) seen.add(qid);
      }
    }
    return seen;
  }

  private buildExamPayload(
    attempt: any,
    sections: DrawnGateSection[],
    responses: Record<string, GateResponseEntry>
  ) {
    const renderedSections = sections.map((sec) => ({
      key: sec.key,
      label: sec.label,
      questions: (sec.questionIds || [])
        .map((id) => gateBankService.getQuestionById(id))
        .filter((q): q is NonNullable<typeof q> => Boolean(q))
        .map((q) => gateBankService.sanitizeQuestion(q)),
    }));

    return {
      attempt: {
        id: attempt.id,
        stream: attempt.stream,
        mode: attempt.mode,
        targetSubject: attempt.targetSubject,
        targetPaperCode: attempt.targetPaperCode,
        title: attempt.title,
        status: attempt.status,
        startedAt: attempt.startedAt,
        expiresAt: attempt.expiresAt,
        durationSeconds: attempt.durationSeconds,
        maxMarks: attempt.maxMarks,
        violationsCount: attempt.violationsCount,
        maxViolationWarnings: MAX_VIOLATION_WARNINGS,
        remainingSeconds: this.getRemainingSeconds(attempt),
      },
      sections: renderedSections,
      responses,
    };
  }

  public async startOrResumeAttempt(userId: string, input: StartGateAttemptInput) {
    await gateBankService.ensureLoadedAndSynced();
    const cutoffs = await gateCutoffService.getCutoffs();
    const mode: GateTestModeValue = input.mode || 'FULL_MOCK';

    if (input.resumeExisting) {
      const active = await prisma.gateTestAttempt.findFirst({
        where: {
          userId,
          stream: input.stream,
          mode: mode as GateTestMode,
          status: GateAttemptStatus.IN_PROGRESS,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (active) {
        const remaining = this.getRemainingSeconds(active);
        if (remaining > 5) {
          return this.buildExamPayload(
            active,
            (active.drawnPaperSnapshot as unknown as DrawnGateSection[]) || [],
            (active.responses as unknown as Record<string, GateResponseEntry>) || {}
          );
        }
        await this.finalizeAttempt(active.id, userId, 'TIME_UP');
      }
    }

    const unseenIds =
      input.unseenFirst !== false ? await this.collectSeenQuestionIds(userId) : new Set<string>();

    const drawn = gateBankService.drawPaper({
      stream: input.stream,
      mode,
      targetSubject: input.targetSubject,
      targetPaperCode: input.targetPaperCode,
      questionTypeFilter: input.questionTypeFilter,
      excludeQuestionIds: unseenIds,
    });

    const totalDrawn = drawn.sections.reduce((acc, s) => acc + s.questionIds.length, 0);
    if (totalDrawn === 0) {
      throw new AppError(
        400,
        'No matching GATE questions found for the selected filter. Try a broader filter or run fetch:gate-pyqs.'
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + drawn.durationSeconds * 1000);
    const cutoffBenchmark = cutoffs.latestByStream[input.stream];
    const cutoffSnapshot = cutoffBenchmark ? cutoffBenchmark.generalCutoff : null;

    const initialResponses: Record<string, GateResponseEntry> = {};
    const firstQ = drawn.sections[0]?.questionIds[0];
    if (firstQ) {
      initialResponses[firstQ] = { state: 'not_answered', timeSpentSec: 0 };
    }

    const created = await prisma.gateTestAttempt.create({
      data: {
        userId,
        stream: input.stream,
        mode: mode as GateTestMode,
        targetSubject: mode === 'SUBJECT_DRILL' ? input.targetSubject || null : null,
        targetPaperCode: mode === 'YEAR_PAPER' ? input.targetPaperCode || null : null,
        title: drawn.title,
        status: GateAttemptStatus.IN_PROGRESS,
        startedAt: now,
        expiresAt,
        durationSeconds: drawn.durationSeconds,
        maxMarks: drawn.maxMarks,
        drawnPaperSnapshot: drawn.sections as any,
        responses: initialResponses as any,
        qualifyingCutoffSnapshot: cutoffSnapshot,
      },
    });

    return this.buildExamPayload(created, drawn.sections, initialResponses);
  }

  public async getAttemptPayloadOrAutoFinalize(attemptId: string, userId: string) {
    await gateBankService.ensureLoadedAndSynced();
    const attempt = await prisma.gateTestAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'GATE exam attempt not found');
    }

    const sections = (attempt.drawnPaperSnapshot as unknown as DrawnGateSection[]) || [];
    const responses = (attempt.responses as unknown as Record<string, GateResponseEntry>) || {};

    if (attempt.status === GateAttemptStatus.IN_PROGRESS) {
      const remaining = this.getRemainingSeconds(attempt);
      if (remaining <= 0) {
        return this.finalizeAttempt(attemptId, userId, 'TIME_UP');
      }
      return this.buildExamPayload(attempt, sections, responses);
    }

    return this.getAttemptReview(attemptId, userId);
  }

  public async saveAnswerProgress(
    attemptId: string,
    userId: string,
    payload: {
      questionId: string;
      selectedIndices?: number[] | null;
      natAnswer?: string | null;
      state?: PaletteState;
      timeSpentSec?: number;
    }
  ) {
    await gateBankService.ensureLoadedAndSynced();
    const attempt = await prisma.gateTestAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'GATE attempt not found');
    }
    if (attempt.status !== GateAttemptStatus.IN_PROGRESS) {
      throw new AppError(409, 'This GATE attempt is already finalized');
    }
    if (this.getRemainingSeconds(attempt) <= 0) {
      return this.finalizeAttempt(attemptId, userId, 'TIME_UP');
    }

    const sections = (attempt.drawnPaperSnapshot as unknown as DrawnGateSection[]) || [];
    const validIds = new Set(sections.flatMap((s) => s.questionIds || []));
    if (!validIds.has(payload.questionId)) {
      throw new AppError(400, 'Question does not belong to this attempt');
    }

    const responses = {
      ...((attempt.responses as unknown as Record<string, GateResponseEntry>) || {}),
    };
    const prev = responses[payload.questionId] || {};
    const q = gateBankService.getQuestionById(payload.questionId);

    const nextIndices =
      payload.selectedIndices !== undefined
        ? normalizeSelectedIndices(payload.selectedIndices)
        : normalizeSelectedIndices(prev.selectedIndices);

    const nextNat =
      payload.natAnswer !== undefined
        ? payload.natAnswer === null
          ? null
          : String(payload.natAnswer).trim() || null
        : prev.natAnswer ?? null;

    const hasVal =
      q?.questionType === 'NAT'
        ? parseNatNumber(nextNat) !== null
        : nextIndices.length > 0;

    let nextState: PaletteState = payload.state || prev.state || 'not_answered';
    if (!hasVal && (nextState === 'answered' || nextState === 'answered_marked')) {
      nextState = 'not_answered';
    }

    responses[payload.questionId] = {
      selectedIndices: q?.questionType === 'NAT' ? [] : nextIndices,
      natAnswer: q?.questionType === 'NAT' ? nextNat : null,
      state: nextState,
      timeSpentSec:
        typeof payload.timeSpentSec === 'number'
          ? Math.max(0, Math.round(payload.timeSpentSec))
          : prev.timeSpentSec || 0,
    };

    await prisma.gateTestAttempt.update({
      where: { id: attemptId },
      data: { responses: responses as any },
    });

    return {
      saved: true,
      questionId: payload.questionId,
      response: responses[payload.questionId],
      remainingSeconds: this.getRemainingSeconds(attempt),
    };
  }

  public async recordViolation(
    attemptId: string,
    userId: string,
    type:
      | 'TAB_SWITCH'
      | 'WINDOW_BLUR'
      | 'FULLSCREEN_EXIT'
      | 'COPY_PASTE_ATTEMPT'
      | 'DEVTOOLS_SHORTCUT'
  ) {
    const attempt = await prisma.gateTestAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'GATE attempt not found');
    }
    if (attempt.status !== GateAttemptStatus.IN_PROGRESS) {
      return {
        violationsCount: attempt.violationsCount,
        maxWarnings: MAX_VIOLATION_WARNINGS,
        autoSubmitted: true,
        status: attempt.status,
      };
    }

    const nextCount = attempt.violationsCount + 1;
    const prevLog = Array.isArray(attempt.violationLog) ? (attempt.violationLog as any[]) : [];
    const nextLog = [...prevLog, { type, at: new Date().toISOString(), count: nextCount }];

    await prisma.gateTestAttempt.update({
      where: { id: attemptId },
      data: {
        violationsCount: nextCount,
        violationLog: nextLog as any,
      },
    });

    if (nextCount > MAX_VIOLATION_WARNINGS) {
      const review = await this.finalizeAttempt(attemptId, userId, 'AUTO_SUBMITTED_CHEAT');
      return {
        violationsCount: nextCount,
        maxWarnings: MAX_VIOLATION_WARNINGS,
        autoSubmitted: true,
        status: 'AUTO_SUBMITTED_CHEAT',
        review,
      };
    }

    return {
      violationsCount: nextCount,
      maxWarnings: MAX_VIOLATION_WARNINGS,
      autoSubmitted: false,
      status: attempt.status,
    };
  }

  public async finalizeAttempt(
    attemptId: string,
    userId: string,
    reason: 'COMPLETED' | 'TIME_UP' | 'AUTO_SUBMITTED_CHEAT' = 'COMPLETED',
    finalResponses?: Record<string, GateResponseEntry>
  ) {
    await gateBankService.ensureLoadedAndSynced();
    const attempt = await prisma.gateTestAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'GATE attempt not found');
    }

    if (attempt.status !== GateAttemptStatus.IN_PROGRESS) {
      return this.getAttemptReview(attemptId, userId);
    }

    const sections = (attempt.drawnPaperSnapshot as unknown as DrawnGateSection[]) || [];
    const mergedResponses: Record<string, GateResponseEntry> = {
      ...((attempt.responses as unknown as Record<string, GateResponseEntry>) || {}),
      ...(finalResponses || {}),
    };

    const scored = scoreGateAttempt({
      sections,
      responses: mergedResponses,
      questionLookup: (id) => gateBankService.getQuestionById(id),
    });

    const targetStatus: GateAttemptStatus =
      reason === 'TIME_UP'
        ? GateAttemptStatus.TIME_UP
        : reason === 'AUTO_SUBMITTED_CHEAT'
          ? GateAttemptStatus.AUTO_SUBMITTED_CHEAT
          : GateAttemptStatus.COMPLETED;

    await prisma.gateTestAttempt.update({
      where: { id: attemptId },
      data: {
        status: targetStatus,
        submittedAt: new Date(),
        responses: mergedResponses as any,
        positiveMarks: scored.positiveMarks,
        negativeMarks: scored.negativeMarks,
        netScore: scored.netScore,
        accuracyPct: scored.accuracyPct,
        correctCount: scored.correctCount,
        wrongCount: scored.wrongCount,
        unattemptedCount: scored.unattemptedCount,
        subjectBreakdown: scored.subjectBreakdown as any,
        typeBreakdown: scored.typeBreakdown as any,
      },
    });

    return this.getAttemptReview(attemptId, userId);
  }

  public async getAttemptReview(attemptId: string, userId: string) {
    await gateBankService.ensureLoadedAndSynced();
    const attempt = await prisma.gateTestAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'GATE attempt not found');
    }

    const sections = (attempt.drawnPaperSnapshot as unknown as DrawnGateSection[]) || [];
    const responses = (attempt.responses as unknown as Record<string, GateResponseEntry>) || {};

    const scored = scoreGateAttempt({
      sections,
      responses,
      questionLookup: (id) => gateBankService.getQuestionById(id),
    });

    const cutoffs = await gateCutoffService.getCutoffs();
    const streamCutoff = cutoffs.latestByStream[attempt.stream as GateStreamValue];

    const scaledGenCutoff =
      streamCutoff && attempt.maxMarks > 0
        ? Number(((streamCutoff.generalCutoff / 100) * attempt.maxMarks).toFixed(2))
        : null;

    const cutoffBenchmark = streamCutoff
      ? {
          examYear: streamCutoff.examYear,
          organizingInstitute: streamCutoff.organizingInstitute,
          generalCutoff: streamCutoff.generalCutoff,
          obcEwsCutoff: streamCutoff.obcEwsCutoff,
          scStPwdCutoff: streamCutoff.scStPwdCutoff,
          iitTargetMarks: streamCutoff.iitTargetMarks,
          scaledGenCutoff,
          delta:
            scaledGenCutoff !== null
              ? Number((attempt.netScore - scaledGenCutoff).toFixed(2))
              : null,
        }
      : null;

    const solutions = scored.scoredQuestions.map((sq) => {
      const q = gateBankService.getQuestionById(sq.questionId);
      return {
        ...sq,
        questionText: q?.questionText || 'Question unavailable',
        options: q?.options || [],
        explanation: q?.explanation || null,
        examYear: q?.examYear || null,
        shiftLabel: q?.shiftLabel || null,
      };
    });

    return {
      attempt: {
        id: attempt.id,
        stream: attempt.stream as GateStreamValue,
        mode: attempt.mode,
        targetSubject: attempt.targetSubject,
        targetPaperCode: attempt.targetPaperCode,
        title: attempt.title,
        status: attempt.status,
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        durationSeconds: attempt.durationSeconds,
        positiveMarks: attempt.positiveMarks,
        negativeMarks: attempt.negativeMarks,
        netScore: attempt.netScore,
        maxMarks: attempt.maxMarks,
        accuracyPct: attempt.accuracyPct,
        correctCount: attempt.correctCount,
        wrongCount: attempt.wrongCount,
        unattemptedCount: attempt.unattemptedCount,
        violationsCount: attempt.violationsCount,
        violationLog: attempt.violationLog,
      },
      cutoffBenchmark,
      subjectBreakdown: scored.subjectBreakdown,
      typeBreakdown: scored.typeBreakdown,
      solutions,
    };
  }

  public async getDashboardData(userId: string, streamParam?: GateStreamValue) {
    await gateBankService.ensureLoadedAndSynced();
    const poolStats = gateBankService.getPoolStats();
    const cutoffs = await gateCutoffService.getCutoffs();
    const stream: GateStreamValue = streamParam === 'DA' ? 'DA' : 'CSE';

    const attempts = await prisma.gateTestAttempt.findMany({
      where: { userId, stream },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const activeAttempt = attempts.find(
      (a) => a.status === GateAttemptStatus.IN_PROGRESS && this.getRemainingSeconds(a) > 5
    );
    const finished = attempts.filter((a) => a.status !== GateAttemptStatus.IN_PROGRESS);
    const fullMocks = finished.filter(
      (a) => a.mode === GateTestMode.FULL_MOCK || a.mode === GateTestMode.YEAR_PAPER
    );

    const latestCutoff = cutoffs.latestByStream[stream];
    const genCutoff = latestCutoff?.generalCutoff ?? (stream === 'CSE' ? 29.2 : 29.0);
    const iitTarget = latestCutoff?.iitTargetMarks ?? (stream === 'CSE' ? 62.0 : 58.0);

    const avgNormalized =
      fullMocks.length > 0
        ? Number(
            (
              fullMocks.reduce(
                (acc, a) => acc + (a.maxMarks > 0 ? (a.netScore / a.maxMarks) * 100 : a.netScore),
                0
              ) / fullMocks.length
            ).toFixed(2)
          )
        : null;

    const bestNormalized =
      fullMocks.length > 0
        ? Number(
            Math.max(
              ...fullMocks.map((a) =>
                a.maxMarks > 0 ? (a.netScore / a.maxMarks) * 100 : a.netScore
              )
            ).toFixed(2)
          )
        : null;

    // Aggregate per-subject accuracy across all finished attempts in this stream
    const subjMap = new Map<string, { correct: number; wrong: number; net: number; max: number }>();
    for (const a of finished) {
      const sbs = (a.subjectBreakdown as unknown as {
        subject: string;
        correct: number;
        wrong: number;
        netMarks: number;
        maxMarks: number;
      }[]) || [];
      for (const sb of sbs) {
        const cur = subjMap.get(sb.subject) || { correct: 0, wrong: 0, net: 0, max: 0 };
        cur.correct += sb.correct || 0;
        cur.wrong += sb.wrong || 0;
        cur.net += sb.netMarks || 0;
        cur.max += sb.maxMarks || 0;
        subjMap.set(sb.subject, cur);
      }
    }

    const subjectPerformance = Array.from(subjMap.entries()).map(([subject, s]) => {
      const att = s.correct + s.wrong;
      return {
        subject,
        correct: s.correct,
        wrong: s.wrong,
        accuracyPct: att > 0 ? Number(((s.correct / att) * 100).toFixed(1)) : 0,
        scorePct: s.max > 0 ? Number(((s.net / s.max) * 100).toFixed(1)) : 0,
      };
    });

    const yearPapers = gateBankService.listAvailableYearPapers(stream);

    return {
      stream,
      poolStats,
      cutoffs,
      yearPapers,
      activeAttempt: activeAttempt
        ? {
            id: activeAttempt.id,
            title: activeAttempt.title,
            stream: activeAttempt.stream,
            mode: activeAttempt.mode,
            remainingSeconds: this.getRemainingSeconds(activeAttempt),
          }
        : null,
      overview: {
        totalAttempts: finished.length,
        fullMocksCount: fullMocks.length,
        avgNormalizedScore: avgNormalized,
        bestNormalizedScore: bestNormalized,
        avgAccuracyPct:
          finished.length > 0
            ? Number(
                (
                  finished.reduce((acc, a) => acc + a.accuracyPct, 0) / finished.length
                ).toFixed(1)
              )
            : 0,
        genCutoff,
        iitTarget,
        deltaVsCutoff:
          avgNormalized !== null ? Number((avgNormalized - genCutoff).toFixed(2)) : null,
      },
      trendChart: [...fullMocks]
        .reverse()
        .slice(-10)
        .map((a, idx) => {
          const normScore = a.maxMarks > 0 ? Number(((a.netScore / a.maxMarks) * 100).toFixed(2)) : a.netScore;
          return {
            label: `#${idx + 1}`,
            title: a.title,
            score: normScore,
            cutoff: genCutoff,
            iitTarget,
            date: a.createdAt,
          };
        }),
      subjectPerformance,
      recentAttempts: finished.slice(0, 20).map((a) => {
        const normScore =
          a.maxMarks > 0 ? Number(((a.netScore / a.maxMarks) * 100).toFixed(2)) : a.netScore;
        const refCutoff =
          a.mode === GateTestMode.FULL_MOCK || a.mode === GateTestMode.YEAR_PAPER
            ? genCutoff
            : null;
        return {
          id: a.id,
          title: a.title,
          stream: a.stream as GateStreamValue,
          mode: a.mode,
          targetSubject: a.targetSubject,
          targetPaperCode: a.targetPaperCode,
          status: a.status,
          positiveMarks: a.positiveMarks,
          negativeMarks: a.negativeMarks,
          netScore: a.netScore,
          maxMarks: a.maxMarks,
          normalizedPct: normScore,
          accuracyPct: a.accuracyPct,
          violationsCount: a.violationsCount,
          cutoffMarks: refCutoff,
          cutoffDelta:
            typeof refCutoff === 'number'
              ? Number((normScore - refCutoff).toFixed(2))
              : null,
          submittedAt: a.submittedAt || a.updatedAt,
        };
      }),
    };
  }

  public async exportAttemptAssessment(
    attemptId: string,
    userId: string,
    format: GateExportFormat = 'md'
  ) {
    const review = await this.getAttemptReview(attemptId, userId);
    return formatGateAssessmentDownload(review as any, format);
  }

  public async shareAttemptToCourseMaterial(
    attemptId: string,
    userId: string,
    input: {
      courseId?: string;
      createCourseTitle?: string;
      scope?: GateShareScope;
      title?: string;
    }
  ) {
    const review = await this.getAttemptReview(attemptId, userId);
    const scope: GateShareScope = input.scope || 'WRONG_AND_SKIPPED';

    let targetCourseId = input.courseId?.trim();
    let targetCourseTitle = '';
    let createdCourse = false;

    if (targetCourseId) {
      const course = await prisma.course.findUnique({
        where: { id: targetCourseId },
        select: { id: true, title: true },
      });
      if (!course) {
        throw new AppError(404, 'Selected AI LMS course not found');
      }
      targetCourseTitle = course.title;
    } else {
      const desiredTitle = (
        input.createCourseTitle?.trim() ||
        `GATE ${review.attempt.stream} PYQ Revision`
      ).slice(0, 100);
      const existingOwned = await prisma.course.findFirst({
        where: { ownerId: userId, title: desiredTitle },
        select: { id: true, title: true },
      });
      if (existingOwned) {
        targetCourseId = existingOwned.id;
        targetCourseTitle = existingOwned.title;
      } else {
        const created = await courseService.createCourse(userId, {
          title: desiredTitle,
          description: `Revision notes, formulas & step-by-step GATE ${review.attempt.stream} solutions imported from GATE Prep tests.`,
          visibility: CourseVisibility.PRIVATE,
        });
        targetCourseId = created.id;
        targetCourseTitle = created.title;
        createdCourse = true;
      }
    }

    const materialTitle = (
      input.title?.trim() ||
      `${review.attempt.title} — ${scope === 'ALL' ? 'Full Assessment' : 'Mistake Notebook'}`
    ).slice(0, 115);

    const content = buildGateStudyMaterialContent(review as any, scope);
    const material = await materialService.createTextMaterial(targetCourseId, userId, {
      title: materialTitle,
      content,
    });

    await jobQueue.enqueue('PROCESS_MATERIAL', material.id);

    return {
      courseId: targetCourseId,
      courseTitle: targetCourseTitle,
      createdCourse,
      material,
      materialsUrl: `/dashboard/courses/${targetCourseId}?tab=materials`,
      learnUrl: `/dashboard/courses/${targetCourseId}?tab=learn`,
    };
  }
}

export const gateExamService = new GateExamService();
