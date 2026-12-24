import {
  exactNegativePenalty,
  GateQuestionTypeValue,
  GateStreamValue,
  PaletteState,
} from './gateConstants';

export interface GatePoolQuestion {
  id: string;
  contentHash: string;
  stream: GateStreamValue;
  subject: string;
  topic: string | null;
  examYear: number | null;
  paperCode: string | null;
  shiftLabel: string | null;
  questionType: GateQuestionTypeValue;
  marks: number;
  negativeMarks: number;
  questionText: string;
  options: string[];
  correctOptionIndices: number[];
  natAnswerMin: number | null;
  natAnswerMax: number | null;
  natDisplayAnswer: string | null;
  explanation: string | null;
  sourceTag: string | null;
}

export interface GateResponseEntry {
  selectedIndices?: number[] | null;
  natAnswer?: string | null;
  state?: PaletteState;
  timeSpentSec?: number;
}

export interface DrawnGateSection {
  key: 'GA' | 'CORE';
  label: string;
  questionIds: string[];
}

export interface ScoredGateQuestion {
  questionId: string;
  sectionKey: 'GA' | 'CORE';
  subject: string;
  topic: string | null;
  questionType: GateQuestionTypeValue;
  marks: number;
  negativePenalty: number;
  questionNo: number;
  selectedIndices: number[];
  natAnswer: string | null;
  correctOptionIndices: number[];
  natAnswerMin: number | null;
  natAnswerMax: number | null;
  natDisplayAnswer: string | null;
  paletteState: PaletteState;
  isEvaluated: boolean;
  outcome: 'CORRECT' | 'WRONG' | 'UNATTEMPTED' | 'MARKED_UNANSWERED';
  marksAwarded: number;
  timeSpentSec: number;
  speedTag: 'FAST_CORRECT' | 'SLOW' | 'NEGATIVE_TRAP' | 'NORMAL';
}

export interface GateSubjectBreakdown {
  subject: string;
  totalQuestions: number;
  correct: number;
  wrong: number;
  unattempted: number;
  positiveMarks: number;
  negativeMarks: number;
  netMarks: number;
  maxMarks: number;
  accuracyPct: number;
}

export interface GateTypeBreakdown {
  questionType: GateQuestionTypeValue;
  totalQuestions: number;
  correct: number;
  wrong: number;
  unattempted: number;
  positiveMarks: number;
  negativeMarks: number;
  netMarks: number;
  maxMarks: number;
  accuracyPct: number;
}

export interface GateScoringResult {
  positiveMarks: number;
  negativeMarks: number;
  netScore: number;
  maxMarks: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  accuracyPct: number;
  subjectBreakdown: GateSubjectBreakdown[];
  typeBreakdown: GateTypeBreakdown[];
  scoredQuestions: ScoredGateQuestion[];
}

export function normalizeSelectedIndices(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<number>();
  for (const v of raw) {
    const num = Number(v);
    if (Number.isInteger(num) && num >= 0 && num <= 3) {
      valid.add(num);
    }
  }
  return Array.from(valid).sort((a, b) => a - b);
}

export function parseNatNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  // Accept standard signed integers/decimals only
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function scoreGateAttempt(options: {
  sections: DrawnGateSection[];
  responses: Record<string, GateResponseEntry>;
  questionLookup: (id: string) => GatePoolQuestion | undefined;
}): GateScoringResult {
  let positiveMarks = 0;
  let negativeMarks = 0;
  let maxMarks = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;

  const subjectStats = new Map<
    string,
    {
      totalQuestions: number;
      correct: number;
      wrong: number;
      unattempted: number;
      positiveMarks: number;
      negativeMarks: number;
      maxMarks: number;
    }
  >();

  const typeStats = new Map<
    GateQuestionTypeValue,
    {
      totalQuestions: number;
      correct: number;
      wrong: number;
      unattempted: number;
      positiveMarks: number;
      negativeMarks: number;
      maxMarks: number;
    }
  >();

  for (const t of ['MCQ', 'MSQ', 'NAT'] as GateQuestionTypeValue[]) {
    typeStats.set(t, {
      totalQuestions: 0,
      correct: 0,
      wrong: 0,
      unattempted: 0,
      positiveMarks: 0,
      negativeMarks: 0,
      maxMarks: 0,
    });
  }

  const scoredQuestions: ScoredGateQuestion[] = [];
  let globalQNo = 1;

  for (const sec of options.sections) {
    for (const qId of sec.questionIds) {
      const q = options.questionLookup(qId);
      const qMarks = q?.marks === 2 ? 2 : 1;
      const qType: GateQuestionTypeValue = q?.questionType || 'MCQ';
      const qSubject = q?.subject || 'General Aptitude';
      const negPenalty = exactNegativePenalty(qType, qMarks);
      maxMarks += qMarks;

      if (!subjectStats.has(qSubject)) {
        subjectStats.set(qSubject, {
          totalQuestions: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          positiveMarks: 0,
          negativeMarks: 0,
          maxMarks: 0,
        });
      }
      const sAgg = subjectStats.get(qSubject)!;
      const tAgg = typeStats.get(qType)!;
      sAgg.totalQuestions += 1;
      sAgg.maxMarks += qMarks;
      tAgg.totalQuestions += 1;
      tAgg.maxMarks += qMarks;

      const rawResp = options.responses?.[qId] || {};
      const paletteState: PaletteState = rawResp.state || 'not_visited';
      const timeSpentSec = Math.max(0, Math.round(Number(rawResp.timeSpentSec) || 0));
      const selectedIndices = normalizeSelectedIndices(rawResp.selectedIndices);
      const natAnswer =
        typeof rawResp.natAnswer === 'string' && rawResp.natAnswer.trim()
          ? rawResp.natAnswer.trim()
          : null;
      const natNumeric = parseNatNumber(natAnswer);

      const hasResponse =
        qType === 'NAT'
          ? natNumeric !== null
          : qType === 'MCQ'
            ? selectedIndices.length === 1
            : selectedIndices.length >= 1;

      // Official TCS iON GATE rule: ONLY 'answered' and 'answered_marked' count for evaluation
      const isEvaluated =
        hasResponse && (paletteState === 'answered' || paletteState === 'answered_marked');

      let outcome: ScoredGateQuestion['outcome'] = 'UNATTEMPTED';
      let marksAwarded = 0;

      if (isEvaluated && q) {
        let isRight = false;
        if (qType === 'MCQ') {
          isRight =
            selectedIndices.length === 1 &&
            q.correctOptionIndices.length === 1 &&
            selectedIndices[0] === q.correctOptionIndices[0];
        } else if (qType === 'MSQ') {
          const expected = [...q.correctOptionIndices].sort((a, b) => a - b);
          isRight =
            expected.length > 0 &&
            selectedIndices.length === expected.length &&
            selectedIndices.every((v, idx) => v === expected[idx]);
        } else if (qType === 'NAT' && natNumeric !== null) {
          const min = q.natAnswerMin;
          const max = q.natAnswerMax;
          if (min !== null && max !== null) {
            isRight = natNumeric >= min - 1e-6 && natNumeric <= max + 1e-6;
          }
        }

        if (isRight) {
          outcome = 'CORRECT';
          marksAwarded = qMarks;
          positiveMarks += qMarks;
          correctCount += 1;
          sAgg.correct += 1;
          sAgg.positiveMarks += qMarks;
          tAgg.correct += 1;
          tAgg.positiveMarks += qMarks;
        } else {
          outcome = 'WRONG';
          marksAwarded = negPenalty > 0 ? -negPenalty : 0;
          negativeMarks += negPenalty;
          wrongCount += 1;
          sAgg.wrong += 1;
          sAgg.negativeMarks += negPenalty;
          tAgg.wrong += 1;
          tAgg.negativeMarks += negPenalty;
        }
      } else {
        outcome = paletteState === 'marked' ? 'MARKED_UNANSWERED' : 'UNATTEMPTED';
        unattemptedCount += 1;
        sAgg.unattempted += 1;
        tAgg.unattempted += 1;
      }

      let speedTag: ScoredGateQuestion['speedTag'] = 'NORMAL';
      if (outcome === 'WRONG' && negPenalty > 0) speedTag = 'NEGATIVE_TRAP';
      else if (outcome === 'CORRECT' && timeSpentSec > 0 && timeSpentSec <= 65) {
        speedTag = 'FAST_CORRECT';
      } else if (timeSpentSec >= 180) {
        speedTag = 'SLOW';
      }

      scoredQuestions.push({
        questionId: qId,
        sectionKey: sec.key,
        subject: qSubject,
        topic: q?.topic || null,
        questionType: qType,
        marks: qMarks,
        negativePenalty: Number(negPenalty.toFixed(4)),
        questionNo: globalQNo++,
        selectedIndices,
        natAnswer,
        correctOptionIndices: q?.correctOptionIndices || [],
        natAnswerMin: q?.natAnswerMin ?? null,
        natAnswerMax: q?.natAnswerMax ?? null,
        natDisplayAnswer: q?.natDisplayAnswer ?? null,
        paletteState,
        isEvaluated,
        outcome,
        marksAwarded: Number(marksAwarded.toFixed(2)),
        timeSpentSec,
        speedTag,
      });
    }
  }

  const netScore = Number((positiveMarks - negativeMarks).toFixed(2));
  const attemptedTotal = correctCount + wrongCount;
  const accuracyPct =
    attemptedTotal > 0 ? Number(((correctCount / attemptedTotal) * 100).toFixed(1)) : 0;

  const subjectBreakdown: GateSubjectBreakdown[] = Array.from(subjectStats.entries()).map(
    ([subject, st]) => {
      const att = st.correct + st.wrong;
      return {
        subject,
        totalQuestions: st.totalQuestions,
        correct: st.correct,
        wrong: st.wrong,
        unattempted: st.unattempted,
        positiveMarks: Number(st.positiveMarks.toFixed(2)),
        negativeMarks: Number(st.negativeMarks.toFixed(2)),
        netMarks: Number((st.positiveMarks - st.negativeMarks).toFixed(2)),
        maxMarks: st.maxMarks,
        accuracyPct: att > 0 ? Number(((st.correct / att) * 100).toFixed(1)) : 0,
      };
    }
  );

  const typeBreakdown: GateTypeBreakdown[] = Array.from(typeStats.entries())
    .filter(([, st]) => st.totalQuestions > 0)
    .map(([questionType, st]) => {
      const att = st.correct + st.wrong;
      return {
        questionType,
        totalQuestions: st.totalQuestions,
        correct: st.correct,
        wrong: st.wrong,
        unattempted: st.unattempted,
        positiveMarks: Number(st.positiveMarks.toFixed(2)),
        negativeMarks: Number(st.negativeMarks.toFixed(2)),
        netMarks: Number((st.positiveMarks - st.negativeMarks).toFixed(2)),
        maxMarks: st.maxMarks,
        accuracyPct: att > 0 ? Number(((st.correct / att) * 100).toFixed(1)) : 0,
      };
    });

  return {
    positiveMarks: Number(positiveMarks.toFixed(2)),
    negativeMarks: Number(negativeMarks.toFixed(2)),
    netScore,
    maxMarks,
    correctCount,
    wrongCount,
    unattemptedCount,
    accuracyPct,
    subjectBreakdown,
    typeBreakdown,
    scoredQuestions,
  };
}
