import crypto from 'crypto';
import { CourseVisibility } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import {
  PaletteState,
  SECTION_LABELS,
  SSC_DEST_PASSAGES,
  SscAttemptStatusValue,
  SscSectionBlueprint,
  SscSectionValue,
  SscTestModeValue,
  SscTierValue,
  TIER_1_BLUEPRINT,
  TIER_2_BLUEPRINT,
} from '../lib/sscConstants';
import {
  evaluateDestTyping,
  QuestionResponseEntry,
  scoreAttemptPaper,
} from '../lib/sscScoring';
import {
  buildSscStudyMaterialContent,
  formatSscAssessmentDownload,
  SscExportFormat,
  SscShareScope,
} from '../lib/sscExport';
import {
  DrawnPaperSection,
  SanitizedSscQuestion,
  sscBankService,
  SscEnglishFocus,
} from './sscBankService';
import { sscCutoffService } from './sscCutoffService';
import { courseService } from './courseService';
import { materialService } from './materialService';
import { jobQueue } from './jobQueue';

export interface StartSscAttemptInput {
  tier: SscTierValue;
  mode?: SscTestModeValue;
  targetSection?: SscSectionValue;
  englishFocus?: SscEnglishFocus;
  unseenFirst?: boolean;
  resumeExisting?: boolean;
}

export interface ViolationLogEntry {
  type: string;
  at: string;
  strike: number;
}

interface Tier2SectionGroupState {
  key: string;
  label: string;
  durationSeconds: number;
}

interface AttemptSectionRuntimeState {
  activeGroupIdx?: number;
  activeGroupStartedAt?: string;
  activeGroupExpiresAt?: string;
  lockedGroups?: string[];
  timerGroups?: Tier2SectionGroupState[];
  destPassage?: {
    id: string;
    title: string;
    text: string;
    targetKeyDepressions: number;
  };
}

export class SscExamService {
  private async hydrateActivePayload(attempt: {
    id: string;
    tier: string;
    mode: string;
    targetSection: string | null;
    title: string;
    status: string;
    startedAt: Date;
    expiresAt: Date;
    durationSeconds: number;
    maxMarks: number;
    drawnPaperSnapshot: unknown;
    sectionState: unknown;
    responses: unknown;
    violationsCount: number;
    violationLog: unknown;
  }) {
    await sscBankService.ensureLoadedAndSynced();
    const sections = (attempt.drawnPaperSnapshot as unknown as DrawnPaperSection[]) || [];
    const runtimeState = (attempt.sectionState as AttemptSectionRuntimeState) || {};
    const responses = (attempt.responses as Record<string, any>) || {};
    const violationLog = (attempt.violationLog as ViolationLogEntry[]) || [];

    const questionMap: Record<string, SanitizedSscQuestion> = {};
    for (const sec of sections) {
      for (const qId of sec.questionIds) {
        const fullQ = sscBankService.getQuestionById(qId);
        if (fullQ) {
          questionMap[qId] = sscBankService.sanitizeQuestion(fullQ);
        }
      }
    }

    const nowMs = Date.now();
    const serverRemainingMs = Math.max(0, attempt.expiresAt.getTime() - nowMs);

    return {
      attempt: {
        id: attempt.id,
        tier: attempt.tier as SscTierValue,
        mode: attempt.mode as SscTestModeValue,
        targetSection: attempt.targetSection as SscSectionValue | null,
        title: attempt.title,
        status: attempt.status as SscAttemptStatusValue,
        startedAt: attempt.startedAt,
        expiresAt: attempt.expiresAt,
        serverRemainingMs,
        durationSeconds: attempt.durationSeconds,
        maxMarks: attempt.maxMarks,
        violationsCount: attempt.violationsCount,
        maxWarnings: 2,
        violationLog,
      },
      sections,
      questionsById: questionMap,
      sectionState: runtimeState,
      responses,
    };
  }

  private async getUserSeenQuestionIds(userId: string): Promise<Set<string>> {
    const recent = await prisma.sscTestAttempt.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 15,
      select: { drawnPaperSnapshot: true },
    });

    const seen = new Set<string>();
    for (const row of recent) {
      const sections = (row.drawnPaperSnapshot as unknown as DrawnPaperSection[]) || [];
      for (const s of sections) {
        if (Array.isArray(s.questionIds)) {
          for (const qId of s.questionIds) seen.add(qId);
        }
      }
    }
    return seen;
  }

  public async getAttemptPayloadOrAutoFinalize(attemptId: string, userId: string) {
    const attempt = await prisma.sscTestAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'SSC test attempt not found');
    }

    // If server timer elapsed while user refreshed or disconnected, finalize automatically
    if (attempt.status === 'IN_PROGRESS' && Date.now() >= attempt.expiresAt.getTime()) {
      await this.finalizeAttempt(attempt.id, userId, 'TIME_UP');
      return { expiredAndSubmitted: true, attemptId: attempt.id };
    }

    if (attempt.status !== 'IN_PROGRESS') {
      return { expiredAndSubmitted: true, attemptId: attempt.id };
    }

    return {
      expiredAndSubmitted: false,
      ...(await this.hydrateActivePayload(attempt)),
    };
  }

  public async startOrResumeAttempt(userId: string, input: StartSscAttemptInput) {
    await sscBankService.ensureLoadedAndSynced();
    const cutoffs = await sscCutoffService.getCutoffs();

    const mode: SscTestModeValue = input.mode || 'RANDOM_FULL';
    if (input.resumeExisting !== false) {
      const existing = await prisma.sscTestAttempt.findFirst({
        where: {
          userId,
          tier: input.tier,
          mode,
          status: 'IN_PROGRESS',
          ...(input.targetSection ? { targetSection: input.targetSection } : {}),
        },
        orderBy: { startedAt: 'desc' },
      });

      if (existing) {
        if (Date.now() >= existing.expiresAt.getTime()) {
          await this.finalizeAttempt(existing.id, userId, 'TIME_UP');
        } else {
          return this.hydrateActivePayload(existing);
        }
      }
    }

    const seenIds = await this.getUserSeenQuestionIds(userId);
    const unseenFirst = input.unseenFirst !== false;
    const now = new Date();

    // ── DEST Typing Speed Test (Tier 2 Section III Module 2) ────
    if (mode === 'DEST_TYPING') {
      const passage =
        SSC_DEST_PASSAGES[crypto.randomInt(0, SSC_DEST_PASSAGES.length)] ||
        SSC_DEST_PASSAGES[0]!;
      const expiresAt = new Date(now.getTime() + passage.durationSeconds * 1000);

      const created = await prisma.sscTestAttempt.create({
        data: {
          userId,
          tier: 'TIER_2',
          mode: 'DEST_TYPING',
          title: `Tier 2 DEST Typing Test — ${passage.title}`,
          status: 'IN_PROGRESS',
          startedAt: now,
          expiresAt,
          durationSeconds: passage.durationSeconds,
          maxMarks: 100,
          drawnPaperSnapshot: [],
          sectionState: {
            destPassage: {
              id: passage.id,
              title: passage.title,
              text: passage.text,
              targetKeyDepressions: passage.targetKeyDepressions,
            },
          },
          responses: { typedText: '', elapsedSeconds: 0 },
        },
      });

      return this.hydrateActivePayload(created);
    }

    // ── MCQ Random Paper Draw (Full Tier 1, Full Tier 2, or Sectional Drill) ──
    let blueprints: SscSectionBlueprint[] = [];
    let title = '';
    let durationSeconds = 3600;
    let urCutoffSnapshot: number | null = null;
    let sectionState: AttemptSectionRuntimeState = {};

    if (mode === 'SECTIONAL') {
      const targetSec: SscSectionValue = input.targetSection || 'QUANT';
      const marksPositive = input.tier === 'TIER_2' ? 3 : 2;
      const marksNegative = input.tier === 'TIER_2' ? 1 : 0.5;
      const isPassageOnly = targetSec === 'ENGLISH' && input.englishFocus === 'PASSAGE_ONLY';
      const isStandaloneOnly =
        targetSec === 'ENGLISH' && input.englishFocus === 'STANDALONE_ONLY';
      const qCount = isPassageOnly ? 5 : targetSec === 'COMPUTER' ? 20 : 25;
      const moduleLabel = isPassageOnly
        ? 'Comprehension Passage Drill (Linked Set)'
        : isStandaloneOnly
          ? 'English Grammar & Vocabulary Drill'
          : `Sectional Quick Drill: ${SECTION_LABELS[targetSec]}`;

      blueprints = [
        {
          key: `DRILL_${targetSec}`,
          label: isPassageOnly ? 'Comprehension Passages' : SECTION_LABELS[targetSec],
          section: targetSec,
          moduleName: moduleLabel,
          questionCount: qCount,
          marksPositive,
          marksNegative,
          sectionTimeSeconds: null,
        },
      ];
      title = isPassageOnly
        ? `${input.tier === 'TIER_2' ? 'Tier 2' : 'Tier 1'} Drill — Comprehension Passages`
        : isStandaloneOnly
          ? `${input.tier === 'TIER_2' ? 'Tier 2' : 'Tier 1'} Drill — English (Grammar & Vocab)`
          : `${input.tier === 'TIER_2' ? 'Tier 2' : 'Tier 1'} Drill — ${SECTION_LABELS[targetSec]}`;
    } else if (input.tier === 'TIER_1') {
      blueprints = TIER_1_BLUEPRINT;
      title = `SSC CGL Tier 1 Mock (${now.toLocaleDateString('en-IN')})`;
      durationSeconds = 3600;
      urCutoffSnapshot = cutoffs.tier1Latest?.cutoffMarks || 136.4;
    } else {
      blueprints = TIER_2_BLUEPRINT;
      title = `SSC CGL Tier 2 Paper-I Mock (${now.toLocaleDateString('en-IN')})`;
      durationSeconds = 3600 + 3600 + 900; // 135 minutes across 3 timed sections
      urCutoffSnapshot = cutoffs.tier2Latest?.cutoffMarks || 319.0;

      const timerGroups: Tier2SectionGroupState[] = [
        { key: 'T2_SEC_1', label: 'Section I (Math + Reasoning)', durationSeconds: 3600 },
        { key: 'T2_SEC_2', label: 'Section II (English + GA)', durationSeconds: 3600 },
        { key: 'T2_SEC_3', label: 'Section III (Computer Knowledge)', durationSeconds: 900 },
      ];
      sectionState = {
        timerGroups,
        activeGroupIdx: 0,
        activeGroupStartedAt: now.toISOString(),
        activeGroupExpiresAt: new Date(now.getTime() + 3600 * 1000).toISOString(),
        lockedGroups: [],
      };
    }

    const excludeIds = new Set<string>();
    const drawnSections: DrawnPaperSection[] = [];
    let totalDrawn = 0;
    let meritMaxMarks = 0;

    for (const bp of blueprints) {
      const picked = sscBankService.sampleSectionQuestions({
        section: bp.section,
        count: bp.questionCount,
        preferredTier: input.tier,
        seenIds,
        unseenFirst,
        excludeIds,
        englishFocus: bp.section === 'ENGLISH' ? input.englishFocus : undefined,
      });

      for (const q of picked) excludeIds.add(q.id);
      totalDrawn += picked.length;
      if (!bp.qualifyingOnly) {
        meritMaxMarks += picked.length * bp.marksPositive;
      }

      drawnSections.push({
        key: bp.key,
        label: bp.label,
        section: bp.section,
        moduleName: bp.moduleName,
        marksPositive: bp.marksPositive,
        marksNegative: bp.marksNegative,
        sectionTimeSeconds: bp.sectionTimeSeconds,
        timerGroupKey: bp.timerGroupKey,
        qualifyingOnly: bp.qualifyingOnly,
        questionIds: picked.map((q) => q.id),
      });
    }

    if (totalDrawn === 0) {
      throw new AppError(
        400,
        'SSC question bank is empty. Please ingest PYQs via npm run ingest:ssc.'
      );
    }

    if (mode === 'SECTIONAL') {
      durationSeconds = Math.max(300, totalDrawn * 45);
    }

    const expiresAt = new Date(now.getTime() + durationSeconds * 1000);

    const created = await prisma.sscTestAttempt.create({
      data: {
        userId,
        tier: input.tier,
        mode,
        targetSection: mode === 'SECTIONAL' ? input.targetSection || 'QUANT' : null,
        title,
        status: 'IN_PROGRESS',
        startedAt: now,
        expiresAt,
        durationSeconds,
        maxMarks: Number(meritMaxMarks.toFixed(2)),
        drawnPaperSnapshot: drawnSections as any,
        sectionState: sectionState as any,
        responses: {},
        urCutoffSnapshot,
      },
    });

    return this.hydrateActivePayload(created);
  }

  public async saveAnswerProgress(
    attemptId: string,
    userId: string,
    payload: {
      questionId?: string;
      selectedIdx?: number | null;
      state?: PaletteState;
      timeSpentSec?: number;
      typedText?: string;
      elapsedSeconds?: number;
    }
  ) {
    const attempt = await prisma.sscTestAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'SSC test attempt not found');
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError(400, 'Exam is already finalized');
    }
    if (Date.now() >= attempt.expiresAt.getTime()) {
      return this.finalizeAttempt(attemptId, userId, 'TIME_UP');
    }

    const currentResponses = (attempt.responses as Record<string, any>) || {};
    if (attempt.mode === 'DEST_TYPING') {
      const updated = await prisma.sscTestAttempt.update({
        where: { id: attemptId },
        data: {
          responses: {
            ...currentResponses,
            typedText: payload.typedText ?? currentResponses.typedText ?? '',
            elapsedSeconds:
              typeof payload.elapsedSeconds === 'number'
                ? payload.elapsedSeconds
                : currentResponses.elapsedSeconds || 0,
          },
        },
      });
      return { ok: true, updatedAt: updated.updatedAt };
    }

    if (!payload.questionId) {
      throw new AppError(400, 'questionId is required');
    }

    const existing = (currentResponses[payload.questionId] as QuestionResponseEntry) || {};
    const mergedEntry: QuestionResponseEntry = {
      selectedIdx:
        payload.selectedIdx !== undefined ? payload.selectedIdx : existing.selectedIdx ?? null,
      state: payload.state || existing.state || 'not_answered',
      timeSpentSec:
        typeof payload.timeSpentSec === 'number'
          ? Math.max(0, Math.round(payload.timeSpentSec))
          : existing.timeSpentSec || 0,
    };

    const nextResponses = {
      ...currentResponses,
      [payload.questionId]: mergedEntry,
    };

    await prisma.sscTestAttempt.update({
      where: { id: attemptId },
      data: { responses: nextResponses as any },
    });

    return { ok: true, questionId: payload.questionId, entry: mergedEntry };
  }

  public async advanceTier2Section(attemptId: string, userId: string) {
    const attempt = await prisma.sscTestAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'SSC test attempt not found');
    }
    if (attempt.tier !== 'TIER_2' || attempt.mode !== 'RANDOM_FULL') {
      throw new AppError(400, 'Only Tier 2 full tests use locked sequential sections');
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError(400, 'Attempt already submitted');
    }

    const state = (attempt.sectionState as AttemptSectionRuntimeState) || {};
    const groups = state.timerGroups || [];
    const currentIdx = state.activeGroupIdx ?? 0;

    if (currentIdx + 1 >= groups.length) {
      return this.finalizeAttempt(attemptId, userId, 'COMPLETED');
    }

    const lockedGroups = Array.from(
      new Set([...(state.lockedGroups || []), groups[currentIdx]!.key])
    );
    const nextIdx = currentIdx + 1;
    const nextGroup = groups[nextIdx]!;
    const now = new Date();
    const nextGroupExpiresAt = new Date(now.getTime() + nextGroup.durationSeconds * 1000);

    // Recompute remaining overall exam expiresAt cleanly based on upcoming groups
    const remainingDurationAfterNext = groups
      .slice(nextIdx + 1)
      .reduce((acc, g) => acc + g.durationSeconds, 0);
    const adjustedTotalExpiresAt = new Date(
      nextGroupExpiresAt.getTime() + remainingDurationAfterNext * 1000
    );

    const nextState: AttemptSectionRuntimeState = {
      ...state,
      activeGroupIdx: nextIdx,
      activeGroupStartedAt: now.toISOString(),
      activeGroupExpiresAt: nextGroupExpiresAt.toISOString(),
      lockedGroups,
    };

    const updated = await prisma.sscTestAttempt.update({
      where: { id: attemptId },
      data: {
        sectionState: nextState as any,
        expiresAt: adjustedTotalExpiresAt,
      },
    });

    return {
      autoSubmitted: false,
      sectionState: updated.sectionState,
      expiresAt: updated.expiresAt,
      serverRemainingMs: Math.max(0, updated.expiresAt.getTime() - Date.now()),
    };
  }

  /**
   * Violation Policy:
   * Strike 1 -> Warning 1 (1/2)
   * Strike 2 -> Final Warning 2 (2/2)
   * Strike 3 (exceeding 2 warnings) -> Immediate Auto-Submit!
   */
  public async recordViolation(
    attemptId: string,
    userId: string,
    type: string
  ) {
    const attempt = await prisma.sscTestAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'SSC test attempt not found');
    }

    if (attempt.status !== 'IN_PROGRESS') {
      return {
        autoSubmitted: true,
        violationsCount: attempt.violationsCount,
        maxWarnings: 2,
        status: attempt.status,
      };
    }

    const nextCount = attempt.violationsCount + 1;
    const prevLog = Array.isArray(attempt.violationLog)
      ? (attempt.violationLog as unknown as ViolationLogEntry[])
      : [];
    const nextLog: ViolationLogEntry[] = [
      ...prevLog,
      {
        type,
        at: new Date().toISOString(),
        strike: nextCount,
      },
    ];

    await prisma.sscTestAttempt.update({
      where: { id: attemptId },
      data: {
        violationsCount: nextCount,
        violationLog: nextLog as any,
      },
    });

    if (nextCount > 2) {
      const finalized = await this.finalizeAttempt(attemptId, userId, 'AUTO_SUBMITTED_CHEAT');
      return {
        autoSubmitted: true,
        violationsCount: nextCount,
        maxWarnings: 2,
        attempt: finalized,
      };
    }

    return {
      autoSubmitted: false,
      violationsCount: nextCount,
      warningsRemaining: Math.max(0, 2 - nextCount),
      maxWarnings: 2,
      violationLog: nextLog,
    };
  }

  public async finalizeAttempt(
    attemptId: string,
    userId: string,
    reason: 'COMPLETED' | 'TIME_UP' | 'AUTO_SUBMITTED_CHEAT' = 'COMPLETED',
    latestResponses?: Record<string, any>
  ) {
    await sscBankService.ensureLoadedAndSynced();
    const attempt = await prisma.sscTestAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'SSC test attempt not found');
    }

    if (attempt.status !== 'IN_PROGRESS') {
      return this.getAttemptReview(attemptId, userId);
    }

    const mergedResponses = {
      ...((attempt.responses as Record<string, any>) || {}),
      ...(latestResponses || {}),
    };

    const now = new Date();

    if (attempt.mode === 'DEST_TYPING') {
      const state = (attempt.sectionState as AttemptSectionRuntimeState) || {};
      const passage = state.destPassage;
      const typedText = String(mergedResponses.typedText || '');
      const elapsedSeconds = Math.max(
        1,
        Math.min(
          attempt.durationSeconds,
          Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000)
        )
      );
      const destResult = evaluateDestTyping({
        referenceText: passage?.text || '',
        typedText,
        elapsedSeconds,
        targetKeyDepressions: passage?.targetKeyDepressions || 2000,
      });

      await prisma.sscTestAttempt.update({
        where: { id: attemptId },
        data: {
          status: reason,
          submittedAt: now,
          responses: { ...mergedResponses, destResult } as any,
          positiveMarks: destResult.accuracyPct,
          negativeMarks: destResult.errorPct,
          netScore: destResult.accuracyPct,
          accuracyPct: destResult.accuracyPct,
          correctCount: destResult.keyDepressions,
          wrongCount: Math.round(destResult.errorPct),
          unattemptedCount: Math.max(
            0,
            destResult.targetDepressions - destResult.keyDepressions
          ),
          sectionBreakdown: [destResult] as any,
        },
      });

      return this.getAttemptReview(attemptId, userId);
    }

    const sections = (attempt.drawnPaperSnapshot as unknown as DrawnPaperSection[]) || [];
    const scored = scoreAttemptPaper({
      tier: attempt.tier as SscTierValue,
      sections,
      responses: mergedResponses,
      questionLookup: (id) => sscBankService.getQuestionById(id),
    });

    await prisma.sscTestAttempt.update({
      where: { id: attemptId },
      data: {
        status: reason,
        submittedAt: now,
        responses: mergedResponses as any,
        positiveMarks: scored.positiveMarks,
        negativeMarks: scored.negativeMarks,
        netScore: scored.netScore,
        maxMarks: scored.maxMarks,
        accuracyPct: scored.accuracyPct,
        correctCount: scored.correctCount,
        wrongCount: scored.wrongCount,
        unattemptedCount: scored.unattemptedCount,
        sectionBreakdown: scored.sectionBreakdown as any,
      },
    });

    return this.getAttemptReview(attemptId, userId);
  }

  public async getAttemptReview(attemptId: string, userId: string) {
    await sscBankService.ensureLoadedAndSynced();
    const attempt = await prisma.sscTestAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(404, 'SSC test attempt not found');
    }

    if (attempt.status === 'IN_PROGRESS') {
      throw new AppError(400, 'Complete or submit the test before viewing solutions');
    }

    const sections = (attempt.drawnPaperSnapshot as unknown as DrawnPaperSection[]) || [];
    const responses = (attempt.responses as Record<string, any>) || {};
    const runtimeState = (attempt.sectionState as AttemptSectionRuntimeState) || {};
    const cutoffs = await sscCutoffService.getCutoffs();

    if (attempt.mode === 'DEST_TYPING') {
      return {
        attempt: {
          id: attempt.id,
          tier: attempt.tier,
          mode: attempt.mode,
          title: attempt.title,
          status: attempt.status,
          startedAt: attempt.startedAt,
          submittedAt: attempt.submittedAt,
          durationSeconds: attempt.durationSeconds,
          netScore: attempt.netScore,
          maxMarks: attempt.maxMarks,
          accuracyPct: attempt.accuracyPct,
          violationsCount: attempt.violationsCount,
          violationLog: attempt.violationLog,
        },
        destPassage: runtimeState.destPassage || null,
        destResult: responses.destResult || null,
        typedText: responses.typedText || '',
        cutoffBenchmark: null,
      };
    }

    const rescored = scoreAttemptPaper({
      tier: attempt.tier as SscTierValue,
      sections,
      responses,
      questionLookup: (id) => sscBankService.getQuestionById(id),
    });

    const cutoffBenchmark =
      attempt.mode === 'RANDOM_FULL'
        ? attempt.tier === 'TIER_1'
          ? cutoffs.tier1Latest
          : cutoffs.tier2Latest
        : null;

    const scaledCutoff =
      cutoffBenchmark && cutoffBenchmark.maxMarks > 0 && attempt.maxMarks > 0
        ? Number(
            ((cutoffBenchmark.cutoffMarks / cutoffBenchmark.maxMarks) * attempt.maxMarks).toFixed(2)
          )
        : attempt.urCutoffSnapshot;

    const solutions = rescored.scoredQuestions.map((item) => {
      const q = sscBankService.getQuestionById(item.questionId);
      return {
        ...item,
        questionText: q?.questionText || 'Question unavailable',
        imageUrl: q?.imageUrl || null,
        options: q?.options || ['', '', '', ''],
        explanation: q?.explanation || null,
        examYear: q?.examYear || null,
        shiftLabel: q?.shiftLabel || null,
        topicTag: q?.topicTag || null,
        passageId: q?.passageId || null,
        passageText: q?.passageText || null,
        passagePrompt: q?.passagePrompt || null,
      };
    });

    return {
      attempt: {
        id: attempt.id,
        tier: attempt.tier,
        mode: attempt.mode,
        targetSection: attempt.targetSection,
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
        computerQualifyingScore: rescored.computerQualifyingScore,
        computerQualifyingPassed: rescored.computerQualifyingPassed,
      },
      cutoffBenchmark: cutoffBenchmark
        ? {
            ...cutoffBenchmark,
            scaledCutoffMarks: scaledCutoff,
            delta:
              typeof scaledCutoff === 'number'
                ? Number((attempt.netScore - scaledCutoff).toFixed(2))
                : null,
          }
        : null,
      sectionBreakdown: attempt.sectionBreakdown,
      solutions,
      timeInsights: {
        fastCorrectCount: solutions.filter((s) => s.speedTag === 'FAST_CORRECT').length,
        slowCount: solutions.filter((s) => s.speedTag === 'SLOW').length,
        negativeTrapCount: solutions.filter((s) => s.speedTag === 'NEGATIVE_TRAP').length,
      },
    };
  }

  public async getDashboardData(userId: string) {
    await sscBankService.ensureLoadedAndSynced();
    const [cutoffs, attempts] = await Promise.all([
      sscCutoffService.getCutoffs(),
      prisma.sscTestAttempt.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);

    const poolStats = sscBankService.getPoolStats();
    const activeAttempt = attempts.find(
      (a) => a.status === 'IN_PROGRESS' && Date.now() < a.expiresAt.getTime()
    );
    const finished = attempts.filter((a) => a.status !== 'IN_PROGRESS');

    const fullTier1 = finished.filter((a) => a.tier === 'TIER_1' && a.mode === 'RANDOM_FULL');
    const fullTier2 = finished.filter((a) => a.tier === 'TIER_2' && a.mode === 'RANDOM_FULL');

    const avgOf = (rows: typeof finished) =>
      rows.length > 0
        ? Number((rows.reduce((sum, r) => sum + r.netScore, 0) / rows.length).toFixed(2))
        : null;

    const bestOf = (rows: typeof finished) =>
      rows.length > 0 ? Math.max(...rows.map((r) => r.netScore)) : null;

    const tier1Avg = avgOf(fullTier1);
    const tier2Avg = avgOf(fullTier2);

    // Overall section accuracy across all finished MCQ attempts
    const secAccAgg: Record<string, { correct: number; wrong: number }> = {
      REASONING: { correct: 0, wrong: 0 },
      QUANT: { correct: 0, wrong: 0 },
      ENGLISH: { correct: 0, wrong: 0 },
      GENERAL_AWARENESS: { correct: 0, wrong: 0 },
      COMPUTER: { correct: 0, wrong: 0 },
    };

    for (const att of finished) {
      if (att.mode === 'DEST_TYPING') continue;
      const bd = Array.isArray(att.sectionBreakdown) ? (att.sectionBreakdown as any[]) : [];
      for (const s of bd) {
        if (s?.section && secAccAgg[s.section]) {
          secAccAgg[s.section]!.correct += Number(s.correct) || 0;
          secAccAgg[s.section]!.wrong += Number(s.wrong) || 0;
        }
      }
    }

    const sectionAccuracy = (Object.keys(secAccAgg) as SscSectionValue[]).map((sec) => {
      const { correct, wrong } = secAccAgg[sec]!;
      const tot = correct + wrong;
      return {
        section: sec,
        label: SECTION_LABELS[sec],
        attempted: tot,
        correct,
        accuracyPct: tot > 0 ? Number(((correct / tot) * 100).toFixed(1)) : 0,
      };
    });

    const tier1UrCutoff = cutoffs.tier1Latest?.cutoffMarks ?? 136.4;
    const tier2UrCutoff = cutoffs.tier2Latest?.cutoffMarks ?? 319.0;

    return {
      poolStats,
      cutoffs,
      activeAttempt: activeAttempt
        ? {
            id: activeAttempt.id,
            title: activeAttempt.title,
            tier: activeAttempt.tier,
            mode: activeAttempt.mode,
            serverRemainingMs: Math.max(0, activeAttempt.expiresAt.getTime() - Date.now()),
          }
        : null,
      summary: {
        totalAttempts: finished.length,
        tier1AttemptsCount: fullTier1.length,
        tier2AttemptsCount: fullTier2.length,
        tier1AvgScore: tier1Avg,
        tier2AvgScore: tier2Avg,
        tier1BestScore: bestOf(fullTier1),
        tier2BestScore: bestOf(fullTier2),
        avgAccuracyPct:
          finished.length > 0
            ? Number(
                (
                  finished.reduce((acc, r) => acc + r.accuracyPct, 0) / finished.length
                ).toFixed(1)
              )
            : 0,
        tier1DeltaVsCutoff:
          tier1Avg !== null ? Number((tier1Avg - tier1UrCutoff).toFixed(2)) : null,
        tier2DeltaVsCutoff:
          tier2Avg !== null ? Number((tier2Avg - tier2UrCutoff).toFixed(2)) : null,
      },
      tier1TrendChart: [...fullTier1]
        .reverse()
        .slice(-10)
        .map((a, idx) => ({
          label: `#${idx + 1}`,
          title: a.title,
          score: a.netScore,
          cutoff: tier1UrCutoff,
          date: a.createdAt,
        })),
      sectionAccuracy,
      recentAttempts: finished.slice(0, 20).map((a) => {
        const refCutoff =
          a.mode === 'RANDOM_FULL'
            ? a.tier === 'TIER_1'
              ? tier1UrCutoff
              : tier2UrCutoff
            : null;
        return {
          id: a.id,
          title: a.title,
          tier: a.tier,
          mode: a.mode,
          targetSection: a.targetSection,
          status: a.status,
          positiveMarks: a.positiveMarks,
          negativeMarks: a.negativeMarks,
          netScore: a.netScore,
          maxMarks: a.maxMarks,
          accuracyPct: a.accuracyPct,
          violationsCount: a.violationsCount,
          cutoffMarks: refCutoff,
          cutoffDelta:
            typeof refCutoff === 'number'
              ? Number((a.netScore - refCutoff).toFixed(2))
              : null,
          submittedAt: a.submittedAt || a.updatedAt,
        };
      }),
    };
  }

  public async exportAttemptAssessment(
    attemptId: string,
    userId: string,
    format: SscExportFormat = 'md'
  ) {
    const review = await this.getAttemptReview(attemptId, userId);
    return formatSscAssessmentDownload(review as any, format);
  }

  public async shareAttemptToCourseMaterial(
    attemptId: string,
    userId: string,
    input: {
      courseId?: string;
      createCourseTitle?: string;
      scope?: SscShareScope;
      title?: string;
    }
  ) {
    const review = await this.getAttemptReview(attemptId, userId);
    const scope: SscShareScope = input.scope || 'WRONG_AND_SKIPPED';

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
        input.createCourseTitle?.trim() || 'SSC CGL PYQ Study Material'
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
          description:
            'Auto-generated revision notebook & PYQ solutions imported from SSC CGL Prep tests.',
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

    const content = buildSscStudyMaterialContent(review as any, scope);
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

export const sscExamService = new SscExamService();
