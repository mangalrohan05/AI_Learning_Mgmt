'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  GateActiveExamPayload,
  GateAttemptReviewResponse,
  SscPaletteState,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { PaletteStatusBadge } from '@/components/ssc-cgl/PaletteStatusBadge';
import { SscQuestionContent } from '@/components/ssc-cgl/SscQuestionContent';
import { useExamProctoring } from '@/components/ssc-cgl/useExamProctoring';
import { GateScientificCalculator } from '@/components/gate/GateScientificCalculator';
import { GateNatKeypad } from '@/components/gate/GateNatKeypad';
import {
  AlertTriangle,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  HelpCircle,
  Lock,
  Maximize2,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface GateExamInterfaceProps {
  initialData: GateActiveExamPayload;
  candidateName: string;
  getToken: () => Promise<string | null>;
  onFinished: (review: GateAttemptReviewResponse) => void;
}

interface LocalGateResponse {
  selectedIndices: number[];
  natAnswer: string;
  state: SscPaletteState;
  timeSpentSec: number;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function GateExamInterface({
  initialData,
  candidateName,
  getToken,
  onFinished,
}: GateExamInterfaceProps) {
  const sections = initialData.sections || [];

  const allQuestionsFlat = useMemo(
    () =>
      sections.flatMap((sec, secIdx) =>
        sec.questions.map((q) => ({ secIdx, sectionKey: sec.key, question: q }))
      ),
    [sections]
  );

  const [responses, setResponses] = useState<Record<string, LocalGateResponse>>(() => {
    const out: Record<string, LocalGateResponse> = {};
    for (const item of allQuestionsFlat) {
      const existing = initialData.responses?.[item.question.id];
      out[item.question.id] = {
        selectedIndices: Array.isArray(existing?.selectedIndices)
          ? [...existing!.selectedIndices!]
          : [],
        natAnswer: existing?.natAnswer ? String(existing.natAnswer) : '',
        state: existing?.state || 'not_visited',
        timeSpentSec: Number(existing?.timeSpentSec || 0),
      };
    }
    const firstQ = allQuestionsFlat[0]?.question;
    if (firstQ && out[firstQ.id]?.state === 'not_visited') {
      out[firstQ.id] = { ...out[firstQ.id]!, state: 'not_answered' };
    }
    return out;
  });

  const [activeSecIdx, setActiveSecIdx] = useState(0);
  const [activeQInSec, setActiveQInSec] = useState(0);
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, initialData.attempt.remainingSeconds)
  );
  const [qTimeSec, setQTimeSec] = useState(0);

  const [calcOpen, setCalcOpen] = useState(false);
  const [paperModalOpen, setPaperModalOpen] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isSubmittingRef = useRef(false);
  const responsesRef = useRef(responses);
  responsesRef.current = responses;

  const activeSection = sections[activeSecIdx] || sections[0];
  const currentQuestion = activeSection?.questions[activeQInSec] || allQuestionsFlat[0]?.question;
  const currentQId = currentQuestion?.id || '';
  const currentResp = responses[currentQId] || {
    selectedIndices: [],
    natAnswer: '',
    state: 'not_answered' as SscPaletteState,
    timeSpentSec: 0,
  };

  const globalQuestionNo = useMemo(() => {
    let idx = 1;
    for (let s = 0; s < sections.length; s++) {
      if (s === activeSecIdx) return idx + activeQInSec;
      idx += sections[s]!.questions.length;
    }
    return 1;
  }, [sections, activeSecIdx, activeQInSec]);

  const handleFinalize = useCallback(
    async (
      reason: 'COMPLETED' | 'TIME_UP' | 'AUTO_SUBMITTED_CHEAT' = 'COMPLETED',
      precomputedReview?: GateAttemptReviewResponse
    ) => {
      if (precomputedReview) {
        isSubmittingRef.current = true;
        onFinished(precomputedReview);
        return;
      }
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setSubmitting(true);
      try {
        const token = await getToken();
        if (!token) throw new Error('Session required');
        const payloadResponses: Record<string, any> = {};
        for (const [qid, val] of Object.entries(responsesRef.current)) {
          payloadResponses[qid] = {
            selectedIndices: val.selectedIndices,
            natAnswer: val.natAnswer.trim() || null,
            state: val.state,
            timeSpentSec: val.timeSpentSec,
          };
        }
        const review = await api.submitGateAttempt(token, initialData.attempt.id, {
          reason,
          responses: payloadResponses,
        });
        toast.success(
          reason === 'TIME_UP'
            ? 'Time is up! Your GATE exam was submitted automatically.'
            : reason === 'AUTO_SUBMITTED_CHEAT'
              ? 'Exam auto-submitted due to proctoring violation limit.'
              : 'GATE exam submitted cleanly!'
        );
        onFinished(review);
      } catch (err: any) {
        isSubmittingRef.current = false;
        setSubmitting(false);
        toast.error(err?.message || 'Submission failed');
      }
    },
    [getToken, initialData.attempt.id, onFinished]
  );

  const proctoring = useExamProctoring({
    attemptId: initialData.attempt.id,
    enabled: !submitting,
    initialViolationsCount: initialData.attempt.violationsCount,
    getToken,
    isSubmittingRef,
    recordViolationFn: api.recordGateViolation as any,
    onAutoSubmitByCheat: (review) => handleFinalize('AUTO_SUBMITTED_CHEAT', review),
  });

  // Countdown synced against server expiresAt deadline
  useEffect(() => {
    const deadlineMs = Date.now() + initialData.attempt.remainingSeconds * 1000;
    const id = window.setInterval(() => {
      if (isSubmittingRef.current) return;
      const left = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0) {
        window.clearInterval(id);
        handleFinalize('TIME_UP');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [initialData.attempt.remainingSeconds, handleFinalize]);

  // Per-question active stopwatch
  useEffect(() => {
    if (!currentQId) return;
    setQTimeSec(responsesRef.current[currentQId]?.timeSpentSec || 0);
    const id = window.setInterval(() => {
      if (isSubmittingRef.current) return;
      setQTimeSec((t) => t + 1);
      setResponses((prev) => {
        const cur = prev[currentQId];
        if (!cur) return prev;
        return {
          ...prev,
          [currentQId]: { ...cur, timeSpentSec: (cur.timeSpentSec || 0) + 1 },
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [currentQId]);

  const persistSingleQuestion = useCallback(
    async (qid: string, nextVal: LocalGateResponse) => {
      try {
        const token = await getToken();
        if (!token || isSubmittingRef.current) return;
        await api.saveGateAnswer(token, initialData.attempt.id, {
          questionId: qid,
          selectedIndices: nextVal.selectedIndices,
          natAnswer: nextVal.natAnswer.trim() || null,
          state: nextVal.state,
          timeSpentSec: nextVal.timeSpentSec,
        });
      } catch {
        // Optimistic local state retains everything for final bulk submission
      }
    },
    [getToken, initialData.attempt.id]
  );

  const navigateTo = (secIdx: number, qIdx: number) => {
    const targetQ = sections[secIdx]?.questions[qIdx];
    if (!targetQ) return;
    setActiveSecIdx(secIdx);
    setActiveQInSec(qIdx);
    setResponses((prev) => {
      const existing = prev[targetQ.id];
      if (!existing || existing.state !== 'not_visited') return prev;
      return {
        ...prev,
        [targetQ.id]: { ...existing, state: 'not_answered' },
      };
    });
  };

  const goNextQuestion = () => {
    if (!activeSection) return;
    if (activeQInSec + 1 < activeSection.questions.length) {
      navigateTo(activeSecIdx, activeQInSec + 1);
    } else if (activeSecIdx + 1 < sections.length) {
      navigateTo(activeSecIdx + 1, 0);
    }
  };

  const goPrevQuestion = () => {
    if (activeQInSec > 0) {
      navigateTo(activeSecIdx, activeQInSec - 1);
    } else if (activeSecIdx > 0) {
      const prevLen = sections[activeSecIdx - 1]!.questions.length;
      navigateTo(activeSecIdx - 1, Math.max(0, prevLen - 1));
    }
  };

  const hasValidAnswer = (q: NonNullable<typeof currentQuestion>, r: LocalGateResponse): boolean => {
    if (q.questionType === 'NAT') {
      const trimmed = r.natAnswer.trim();
      return Boolean(trimmed && /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed));
    }
    return r.selectedIndices.length > 0;
  };

  const handleOptionChange = (idx: number) => {
    if (!currentQuestion) return;
    setResponses((prev) => {
      const cur = prev[currentQId]!;
      let nextIndices: number[];
      if (currentQuestion.questionType === 'MCQ') {
        nextIndices = [idx];
      } else {
        nextIndices = cur.selectedIndices.includes(idx)
          ? cur.selectedIndices.filter((x) => x !== idx)
          : [...cur.selectedIndices, idx].sort((a, b) => a - b);
      }
      return {
        ...prev,
        [currentQId]: { ...cur, selectedIndices: nextIndices },
      };
    });
  };

  const handleNatChange = (val: string) => {
    if (!currentQuestion) return;
    setResponses((prev) => {
      const cur = prev[currentQId]!;
      return {
        ...prev,
        [currentQId]: { ...cur, natAnswer: val },
      };
    });
  };

  const handleSaveAndNext = async () => {
    if (!currentQuestion) return;
    const cur = responses[currentQId]!;
    const answered = hasValidAnswer(currentQuestion, cur);
    const nextVal: LocalGateResponse = {
      ...cur,
      state: answered ? 'answered' : 'not_answered',
    };
    setResponses((prev) => ({ ...prev, [currentQId]: nextVal }));
    persistSingleQuestion(currentQId, nextVal);
    goNextQuestion();
  };

  const handleMarkAndNext = async () => {
    if (!currentQuestion) return;
    const cur = responses[currentQId]!;
    const answered = hasValidAnswer(currentQuestion, cur);
    const nextVal: LocalGateResponse = {
      ...cur,
      state: answered ? 'answered_marked' : 'marked',
    };
    setResponses((prev) => ({ ...prev, [currentQId]: nextVal }));
    persistSingleQuestion(currentQId, nextVal);
    goNextQuestion();
  };

  const handleClearResponse = async () => {
    if (!currentQuestion) return;
    const cur = responses[currentQId]!;
    const nextVal: LocalGateResponse = {
      ...cur,
      selectedIndices: [],
      natAnswer: '',
      state: 'not_answered',
    };
    setResponses((prev) => ({ ...prev, [currentQId]: nextVal }));
    persistSingleQuestion(currentQId, nextVal);
  };

  const paletteCounts = useMemo(() => {
    const counts: Record<SscPaletteState, number> = {
      not_visited: 0,
      not_answered: 0,
      answered: 0,
      marked: 0,
      answered_marked: 0,
    };
    for (const item of allQuestionsFlat) {
      const st = responses[item.question.id]?.state || 'not_visited';
      counts[st] += 1;
    }
    return counts;
  }, [allQuestionsFlat, responses]);

  if (!currentQuestion || !activeSection) return null;

  const isLowTime = remainingSec <= 300;
  const negText =
    currentQuestion.questionType !== 'MCQ'
      ? 'Nil (No Negative)'
      : currentQuestion.marks === 2
        ? '-2/3 (-0.67)'
        : '-1/3 (-0.33)';

  return (
    <div className="min-h-screen flex flex-col bg-[#eef2f6] text-slate-900 select-none">
      {/* Proctoring Warning Modal */}
      {proctoring.warningModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4">
          <div className="max-w-md w-full rounded-xl bg-white border-2 border-rose-500 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-700">
              <ShieldAlert className="h-7 w-7 shrink-0" />
              <div>
                <h2 className="font-bold text-base">
                  Proctoring Violation Warning ({proctoring.violationsCount}/2)
                </h2>
                <p className="text-xs text-slate-600">
                  Detected: {proctoring.lastReason.replace(/_/g, ' ')}
                </p>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              Switching tabs, leaving fullscreen, copying content, or opening developer tools is
              strictly prohibited during the GATE CBT exam.{' '}
              <strong>Violation #3 will automatically submit your paper.</strong>
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                onClick={proctoring.dismissAndResume}
                className="bg-blue-700 hover:bg-blue-800 text-white"
              >
                Resume Fullscreen Test
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Built-in Virtual Scientific Calculator */}
      <GateScientificCalculator
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
        canCopyToNat={currentQuestion.questionType === 'NAT'}
        onCopyToNat={(val) => handleNatChange(val)}
      />

      {/* Question Paper View Modal */}
      {paperModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="max-w-4xl w-full max-h-[85vh] flex flex-col rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between bg-[#1f3b5c] text-white px-5 py-3">
              <h2 className="font-bold text-sm">
                Full Question Paper View — {activeSection.label}
              </h2>
              <button
                type="button"
                onClick={() => setPaperModalOpen(false)}
                className="rounded p-1 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {activeSection.questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="rounded-lg border border-slate-200 p-4 bg-slate-50/70 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-bold text-slate-900">
                      Q{qIdx + 1}. [{q.subject} · {q.questionType} · +{q.marks}M]
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigateTo(activeSecIdx, qIdx);
                        setPaperModalOpen(false);
                      }}
                      className="text-blue-700 font-semibold hover:underline"
                    >
                      Jump to Question
                    </button>
                  </div>
                  <SscQuestionContent text={q.questionText} tone="exam" className="text-xs sm:text-sm" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Instructions Modal */}
      {infoModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="max-w-lg w-full rounded-xl bg-white border border-slate-300 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="font-bold text-sm">GATE Marking & Interface Quick Guide</h2>
              <button type="button" onClick={() => setInfoModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="text-xs text-slate-700 space-y-2 list-disc pl-4">
              <li>
                <strong>MCQ:</strong> +1 (−1/3) or +2 (−2/3) negative marking for wrong choice.
              </li>
              <li>
                <strong>MSQ:</strong> Select all correct checkboxes. Zero negative marking; full marks
                require exact set match.
              </li>
              <li>
                <strong>NAT:</strong> Enter numerical answer using the virtual keypad. Zero negative marking.
              </li>
              <li>
                Use <strong>Calculator</strong> in the top bar anytime. Both{' '}
                <strong>Answered</strong> and <strong>Answered &amp; Marked for Review</strong> count
                toward scoring.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {submitModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="max-w-md w-full rounded-xl bg-white border border-slate-300 p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-slate-900">Confirm Final Submission</h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded bg-emerald-50 border border-emerald-200 p-2.5">
                <span className="text-emerald-700 block">Answered (Evaluated)</span>
                <strong className="text-lg text-emerald-900">
                  {paletteCounts.answered + paletteCounts.answered_marked}
                </strong>
              </div>
              <div className="rounded bg-slate-100 border border-slate-200 p-2.5">
                <span className="text-slate-600 block">Unattempted / Marked Only</span>
                <strong className="text-lg text-slate-900">
                  {paletteCounts.not_visited + paletteCounts.not_answered + paletteCounts.marked}
                </strong>
              </div>
            </div>
            <p className="text-xs text-slate-600">
              Once submitted, your answers cannot be modified and your scorecard against official GATE
              cutoffs will be generated immediately.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSubmitModalOpen(false)}>
                Return to Exam
              </Button>
              <Button
                type="button"
                disabled={submitting}
                onClick={() => handleFinalize('COMPLETED')}
                className="bg-emerald-700 hover:bg-emerald-800 text-white"
              >
                {submitting ? 'Submitting...' : 'Confirm & Submit'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* TCS iON Dark Navy Header */}
      <header className="bg-[#1f3b5c] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <span className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-bold tracking-wide">
            GATE {initialData.attempt.stream === 'CSE' ? 'CS / IT' : 'DA'}
          </span>
          <h1 className="text-xs sm:text-sm font-semibold truncate">
            {initialData.attempt.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCalcOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
              calcOpen
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            Calculator
          </button>

          <button
            type="button"
            onClick={() => setPaperModalOpen(true)}
            className="hidden sm:inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Question Paper
          </button>

          <button
            type="button"
            onClick={() => setInfoModalOpen(true)}
            className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Instructions
          </button>

          {!proctoring.isFullscreen && (
            <button
              type="button"
              onClick={proctoring.enterFullscreen}
              className="inline-flex items-center gap-1 rounded bg-amber-500 text-slate-950 px-2 py-1 text-xs font-bold cursor-pointer"
            >
              <Maximize2 className="h-3 w-3" />
              Fullscreen
            </button>
          )}

          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-bold ${
              proctoring.violationsCount > 0 ? 'bg-rose-600 text-white' : 'bg-white/10 text-slate-100'
            }`}
          >
            <Lock className="h-3 w-3" />
            {proctoring.violationsCount}/{initialData.attempt.maxViolationWarnings} Warnings
          </span>

          <div
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1 font-mono text-xs sm:text-sm font-bold tabular-nums ${
              isLowTime ? 'bg-rose-600 text-white animate-pulse' : 'bg-white text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{formatClock(remainingSec)}</span>
          </div>
        </div>
      </header>

      {/* Main Two-Column TCS iON Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0 min-h-0">
        {/* Left Question Pane */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col bg-white border-r border-slate-300">
          {/* Section Switcher Bar */}
          <div className="border-b border-slate-300 bg-slate-100 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {sections.map((sec, idx) => {
                const answeredInSec = sec.questions.filter((q) => {
                  const st = responses[q.id]?.state;
                  return st === 'answered' || st === 'answered_marked';
                }).length;
                const isActive = idx === activeSecIdx;
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => navigateTo(idx, 0)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#2563eb] text-white shadow-xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {sec.label} ({answeredInSec}/{sec.questions.length})
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] font-medium text-slate-600">
              Time on Question:{' '}
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {Math.floor(qTimeSec / 60)}m {qTimeSec % 60}s
              </span>
            </div>
          </div>

          {/* Question Metadata Ribbon (Type, Marks, Negative Marking) */}
          <div className="border-b border-slate-200 px-5 py-2.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900 text-sm">
                Question No. {globalQuestionNo}
              </span>
              <span className="rounded bg-blue-100 text-blue-800 px-2 py-0.5 font-bold">
                {currentQuestion.questionType}
              </span>
              <span className="rounded bg-slate-200 text-slate-800 px-2 py-0.5 font-medium">
                {currentQuestion.subject}
              </span>
              {currentQuestion.examYear && (
                <span className="rounded bg-amber-100 text-amber-900 px-2 py-0.5 font-medium">
                  GATE {currentQuestion.examYear}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 font-medium">
              <span className="text-emerald-700 font-semibold">
                Marks: +{currentQuestion.marks}
              </span>
              <span
                className={
                  currentQuestion.questionType === 'MCQ'
                    ? 'text-rose-700 font-semibold'
                    : 'text-emerald-700 font-semibold'
                }
              >
                Negative: {negText}
              </span>
            </div>
          </div>

          {/* Scrollable Question & Answer Input Container */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            <SscQuestionContent
              text={currentQuestion.questionText}
              tone="exam"
              className="text-sm sm:text-base text-slate-900 leading-relaxed font-medium"
            />

            {/* Input Area Based on GATE Question Type */}
            {currentQuestion.questionType === 'NAT' ? (
              <GateNatKeypad value={currentResp.natAnswer} onChange={handleNatChange} />
            ) : (
              <div className="space-y-2.5 max-w-3xl">
                {currentQuestion.questionType === 'MSQ' && (
                  <p className="text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md px-3 py-1.5 inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Multiple Select Question (MSQ): Select ALL correct choices. Zero negative marking.
                  </p>
                )}

                {currentQuestion.options.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const checked = currentResp.selectedIndices.includes(idx);
                  const inputType = currentQuestion.questionType === 'MCQ' ? 'radio' : 'checkbox';
                  return (
                    <label
                      key={idx}
                      className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                        checked
                          ? 'border-blue-600 bg-blue-50/70'
                          : 'border-slate-300 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type={inputType}
                        name={`gate-q-${currentQId}`}
                        checked={checked}
                        onChange={() => handleOptionChange(idx)}
                        className="mt-1 h-4 w-4 accent-blue-700 shrink-0"
                      />
                      <span className="font-bold text-slate-700 shrink-0 mt-0.5">({letter})</span>
                      <span className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                        {opt}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* TCS iON Bottom Action Footer */}
          <div className="border-t border-slate-300 bg-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleMarkAndNext}
                className="bg-white border-violet-400 text-violet-800 hover:bg-violet-50 text-xs sm:text-sm"
              >
                Mark for Review &amp; Next
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleClearResponse}
                className="bg-white border-slate-300 text-slate-700 hover:bg-slate-200 text-xs sm:text-sm"
              >
                Clear Response
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={goPrevQuestion}
                disabled={activeSecIdx === 0 && activeQInSec === 0}
                className="bg-white border-slate-300 text-slate-800 text-xs sm:text-sm gap-1"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                type="button"
                onClick={handleSaveAndNext}
                className="bg-[#2563eb] hover:bg-blue-700 text-white text-xs sm:text-sm gap-1 font-semibold"
              >
                Save &amp; Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Right Question Palette & Candidate Profile */}
        <aside className="lg:col-span-4 xl:col-span-3 flex flex-col bg-[#f8fafc]">
          <div className="border-b border-slate-300 p-4 flex items-center gap-3 bg-white">
            <div className="h-10 w-10 rounded-full bg-[#1f3b5c] text-white flex items-center justify-center shrink-0">
              <UserCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">{candidateName}</div>
              <div className="text-[11px] text-slate-500">
                GATE {initialData.attempt.stream === 'CSE' ? 'CSE / IT' : 'Data Science & AI'} Candidate
              </div>
            </div>
          </div>

          {/* 5-State Legend */}
          <div className="border-b border-slate-300 p-3 grid grid-cols-2 gap-1.5 text-[11px] bg-white">
            <div className="flex items-center gap-1.5">
              <PaletteStatusBadge state="answered" label={paletteCounts.answered} size="sm" />
              <span className="truncate">Answered</span>
            </div>
            <div className="flex items-center gap-1.5">
              <PaletteStatusBadge state="not_answered" label={paletteCounts.not_answered} size="sm" />
              <span className="truncate">Not Answered</span>
            </div>
            <div className="flex items-center gap-1.5">
              <PaletteStatusBadge state="not_visited" label={paletteCounts.not_visited} size="sm" />
              <span className="truncate">Not Visited</span>
            </div>
            <div className="flex items-center gap-1.5">
              <PaletteStatusBadge state="marked" label={paletteCounts.marked} size="sm" />
              <span className="truncate">Marked Review</span>
            </div>
            <div className="col-span-2 flex items-center gap-1.5">
              <PaletteStatusBadge
                state="answered_marked"
                label={paletteCounts.answered_marked}
                size="sm"
              />
              <span className="truncate">Answered &amp; Marked (Evaluated)</span>
            </div>
          </div>

          {/* Palette Grid for Active Section */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 bg-[#dbeafe] px-3 py-1.5 rounded">
              <span>{activeSection.label}</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-blue-900">
                <Eye className="h-3 w-3" />
                {activeSection.questions.length} Qs
              </span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
              {activeSection.questions.map((q, idx) => {
                const st = responses[q.id]?.state || 'not_visited';
                const isCur = idx === activeQInSec;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => navigateTo(activeSecIdx, idx)}
                    className="flex justify-center cursor-pointer"
                    title={`${q.subject} · ${q.questionType} (+${q.marks}M)`}
                  >
                    <PaletteStatusBadge state={st} label={idx + 1} isCurrent={isCur} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-300 p-4 bg-white">
            <Button
              type="button"
              onClick={() => setSubmitModalOpen(true)}
              className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
            >
              Submit Exam
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
