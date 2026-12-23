import {
  PaletteState,
  SscSectionValue,
  SscTierValue,
} from './sscConstants';
import {
  DrawnPaperSection,
  SscPoolQuestion,
} from '../services/sscBankService';

export interface QuestionResponseEntry {
  selectedIdx?: number | null;
  state?: PaletteState;
  timeSpentSec?: number;
}

export interface ScoredQuestionItem {
  questionId: string;
  sectionKey: string;
  section: SscSectionValue;
  questionNo: number;
  selectedIdx: number | null;
  correctOptionIndex: number;
  paletteState: PaletteState;
  isEvaluated: boolean;
  outcome: 'CORRECT' | 'WRONG' | 'UNATTEMPTED' | 'MARKED_UNANSWERED';
  marksAwarded: number;
  timeSpentSec: number;
  speedTag: 'FAST_CORRECT' | 'SLOW' | 'NEGATIVE_TRAP' | 'NORMAL';
}

export interface SectionScoreBreakdown {
  key: string;
  label: string;
  section: SscSectionValue;
  totalQuestions: number;
  correct: number;
  wrong: number;
  unattempted: number;
  positiveMarks: number;
  negativeMarks: number;
  netMarks: number;
  maxMarks: number;
  accuracyPct: number;
  qualifyingOnly?: boolean;
  qualifyingPassed?: boolean;
}

export interface AttemptScoringResult {
  positiveMarks: number;
  negativeMarks: number;
  netScore: number;
  maxMarks: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  accuracyPct: number;
  meritMaxMarks: number;
  meritNetScore: number;
  computerQualifyingScore: number | null;
  computerQualifyingPassed: boolean | null;
  sectionBreakdown: SectionScoreBreakdown[];
  scoredQuestions: ScoredQuestionItem[];
}

export function scoreAttemptPaper(options: {
  tier: SscTierValue;
  sections: DrawnPaperSection[];
  responses: Record<string, QuestionResponseEntry>;
  questionLookup: (id: string) => SscPoolQuestion | undefined;
}): AttemptScoringResult {
  let positiveMarks = 0;
  let negativeMarks = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;
  let maxMarks = 0;
  let meritMaxMarks = 0;
  let meritNetScore = 0;
  let computerQualifyingScore: number | null = null;
  let computerQualifyingPassed: boolean | null = null;

  const sectionBreakdown: SectionScoreBreakdown[] = [];
  const scoredQuestions: ScoredQuestionItem[] = [];

  let globalQNo = 1;

  for (const sec of options.sections) {
    let secCorrect = 0;
    let secWrong = 0;
    let secUnattempted = 0;
    let secPositive = 0;
    let secNegative = 0;
    const secMax = Number((sec.questionIds.length * sec.marksPositive).toFixed(2));

    for (const qId of sec.questionIds) {
      const q = options.questionLookup(qId);
      const rawResp = options.responses?.[qId] || {};
      const paletteState: PaletteState = rawResp.state || 'not_visited';
      const timeSpentSec = Math.max(0, Math.round(Number(rawResp.timeSpentSec) || 0));

      // Official TCS iON rule: ONLY 'answered' (green) and 'answered_marked' (purple + tick) evaluate.
      // Purple-only ('marked') WITHOUT a saved option does NOT count.
      const hasValidChoice =
        typeof rawResp.selectedIdx === 'number' &&
        rawResp.selectedIdx >= 0 &&
        rawResp.selectedIdx <= 3;
      const isEvaluated =
        hasValidChoice &&
        (paletteState === 'answered' || paletteState === 'answered_marked');

      let outcome: ScoredQuestionItem['outcome'] = 'UNATTEMPTED';
      let marksAwarded = 0;

      if (isEvaluated && q) {
        if (rawResp.selectedIdx === q.correctOptionIndex) {
          outcome = 'CORRECT';
          marksAwarded = sec.marksPositive;
          secCorrect += 1;
          secPositive += sec.marksPositive;
        } else {
          outcome = 'WRONG';
          marksAwarded = -sec.marksNegative;
          secWrong += 1;
          secNegative += sec.marksNegative;
        }
      } else {
        outcome = paletteState === 'marked' ? 'MARKED_UNANSWERED' : 'UNATTEMPTED';
        secUnattempted += 1;
      }

      let speedTag: ScoredQuestionItem['speedTag'] = 'NORMAL';
      if (outcome === 'WRONG' && timeSpentSec > 0 && timeSpentSec < 18) {
        speedTag = 'NEGATIVE_TRAP';
      } else if (timeSpentSec > 75) {
        speedTag = 'SLOW';
      } else if (outcome === 'CORRECT' && timeSpentSec > 0 && timeSpentSec <= 35) {
        speedTag = 'FAST_CORRECT';
      }

      scoredQuestions.push({
        questionId: qId,
        sectionKey: sec.key,
        section: sec.section,
        questionNo: globalQNo++,
        selectedIdx: isEvaluated && typeof rawResp.selectedIdx === 'number' ? rawResp.selectedIdx : null,
        correctOptionIndex: q ? q.correctOptionIndex : 0,
        paletteState,
        isEvaluated,
        outcome,
        marksAwarded,
        timeSpentSec,
        speedTag,
      });
    }

    const secNet = Number((secPositive - secNegative).toFixed(2));
    const secAttempted = secCorrect + secWrong;
    const secAcc = secAttempted > 0 ? Number(((secCorrect / secAttempted) * 100).toFixed(1)) : 0;

    let qualifyingPassed: boolean | undefined;
    if (sec.qualifyingOnly) {
      qualifyingPassed = secMax > 0 ? secNet >= secMax * 0.3 : false;
      computerQualifyingScore = secNet;
      computerQualifyingPassed = qualifyingPassed;
    } else {
      meritMaxMarks += secMax;
      meritNetScore += secNet;
    }

    positiveMarks += secPositive;
    negativeMarks += secNegative;
    correctCount += secCorrect;
    wrongCount += secWrong;
    unattemptedCount += secUnattempted;
    maxMarks += secMax;

    sectionBreakdown.push({
      key: sec.key,
      label: sec.label,
      section: sec.section,
      totalQuestions: sec.questionIds.length,
      correct: secCorrect,
      wrong: secWrong,
      unattempted: secUnattempted,
      positiveMarks: Number(secPositive.toFixed(2)),
      negativeMarks: Number(secNegative.toFixed(2)),
      netMarks: secNet,
      maxMarks: secMax,
      accuracyPct: secAcc,
      qualifyingOnly: sec.qualifyingOnly,
      qualifyingPassed,
    });
  }

  const totalAttempted = correctCount + wrongCount;
  const accuracyPct =
    totalAttempted > 0 ? Number(((correctCount / totalAttempted) * 100).toFixed(1)) : 0;

  return {
    positiveMarks: Number(positiveMarks.toFixed(2)),
    negativeMarks: Number(negativeMarks.toFixed(2)),
    netScore:
      options.tier === 'TIER_2' && meritMaxMarks > 0
        ? Number(meritNetScore.toFixed(2))
        : Number((positiveMarks - negativeMarks).toFixed(2)),
    maxMarks:
      options.tier === 'TIER_2' && meritMaxMarks > 0
        ? Number(meritMaxMarks.toFixed(2))
        : Number(maxMarks.toFixed(2)),
    correctCount,
    wrongCount,
    unattemptedCount,
    accuracyPct,
    meritMaxMarks: Number(meritMaxMarks.toFixed(2)),
    meritNetScore: Number(meritNetScore.toFixed(2)),
    computerQualifyingScore,
    computerQualifyingPassed,
    sectionBreakdown,
    scoredQuestions,
  };
}

export interface DestEvaluationResult {
  keyDepressions: number;
  targetDepressions: number;
  durationSeconds: number;
  grossWpm: number;
  netWpm: number;
  errorPct: number;
  accuracyPct: number;
  qualified: boolean;
}

export function evaluateDestTyping(options: {
  referenceText: string;
  typedText: string;
  elapsedSeconds: number;
  targetKeyDepressions: number;
}): DestEvaluationResult {
  const refWords = options.referenceText.trim().split(/\s+/).filter(Boolean);
  const typedWords = options.typedText.trim().split(/\s+/).filter(Boolean);

  const keyDepressions = options.typedText.length;
  const mins = Math.max(0.25, options.elapsedSeconds / 60);

  // Word-by-word LCS / positional match with simple resync tolerance
  let mistakes = 0;
  const compareLen = Math.max(refWords.length, typedWords.length);
  if (typedWords.length === 0) {
    return {
      keyDepressions: 0,
      targetDepressions: options.targetKeyDepressions,
      durationSeconds: options.elapsedSeconds,
      grossWpm: 0,
      netWpm: 0,
      errorPct: 100,
      accuracyPct: 0,
      qualified: false,
    };
  }

  let r = 0;
  let t = 0;
  while (t < typedWords.length && r < refWords.length) {
    if (typedWords[t] === refWords[r]) {
      t += 1;
      r += 1;
    } else if (t + 1 < typedWords.length && typedWords[t + 1] === refWords[r]) {
      // Extra word typed
      mistakes += 1;
      t += 1;
    } else if (r + 1 < refWords.length && typedWords[t] === refWords[r + 1]) {
      // Skipped word
      mistakes += 1;
      r += 1;
    } else {
      mistakes += 1;
      t += 1;
      r += 1;
    }
  }
  if (t < typedWords.length) mistakes += typedWords.length - t;

  // Missing tail words count against completion only within target length
  const expectedWordCap = Math.min(refWords.length, Math.ceil(options.targetKeyDepressions / 5));
  if (r < expectedWordCap) {
    mistakes += expectedWordCap - r;
  }

  const denominator = Math.max(1, Math.min(compareLen, expectedWordCap));
  const errorPct = Number(Math.min(100, (mistakes / denominator) * 100).toFixed(2));
  const accuracyPct = Number(Math.max(0, 100 - errorPct).toFixed(2));
  const grossWpm = Number(((keyDepressions / 5) / mins).toFixed(1));
  const netWpm = Number(Math.max(0, grossWpm * (accuracyPct / 100)).toFixed(1));
  const qualified = errorPct <= 20 && keyDepressions >= Math.floor(options.targetKeyDepressions * 0.85);

  return {
    keyDepressions,
    targetDepressions: options.targetKeyDepressions,
    durationSeconds: options.elapsedSeconds,
    grossWpm,
    netWpm,
    errorPct,
    accuracyPct,
    qualified,
  };
}
