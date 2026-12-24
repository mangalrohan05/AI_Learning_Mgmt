'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  SscActiveExamPayload,
  SscAttemptReviewResponse,
  SscPaletteState,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { PaletteStatusBadge } from '@/components/ssc-cgl/PaletteStatusBadge';
import { SscQuestionContent } from '@/components/ssc-cgl/SscQuestionContent';
import { useExamProctoring } from '@/components/ssc-cgl/useExamProctoring';
import {
  AlertTriangle,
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

interface TcsIonExamInterfaceProps {
  initialData: SscActiveExamPayload;
  candidateName: string;
  getToken: () => Promise<string | null>;
  onFinished: (review: SscAttemptReviewResponse) => void;
}

interface LocalQuestionEntry {
  selectedIdx: number | null;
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

export function TcsIonExamInterface({
  initialData,
  candidateName,
  getToken,
  onFinished,
}: TcsIonExamInterfaceProps) {
  const attemptId = initialData.attempt.id;
  const isTier2 =
    initialData.attempt.tier === 'TIER_2' &&
    initialData.attempt.mode === 'RANDOM_FULL';

  const sections = initialData.sections;
  const questionsById = initialData.questionsById;

  const [sectionState, setSectionState] = useState(initialData.sectionState);
  const [expiresAtMs, setExpiresAtMs] = useState<number>(() =>
    Date.now() + initialData.attempt.serverRemainingMs
  );
  const [sectionExpiresAtMs, setSectionExpiresAtMs] = useState<number | null>(() => {
    if (isTier2 && initialData.sectionState?.activeGroupExpiresAt) {
      const serverNow = new Date(initialData.attempt.expiresAt).getTime() - initialData.attempt.serverRemainingMs;
      const offset = new Date(initialData.sectionState.activeGroupExpiresAt).getTime() - serverNow;
      return Date.now() + Math.max(0, offset);
    }
    return null;
  });

  const [remainingSec, setRemainingSec] = useState<number>(() =>
    Math.ceil(initialData.attempt.serverRemainingMs / 1000)
  );
  const [sectionRemainingSec, setSectionRemainingSec] = useState<number | null>(() =>
    sectionExpiresAtMs ? Math.ceil(Math.max(0, sectionExpiresAtMs - Date.now()) / 1000) : null
  );

  // Determine initially unlocked section index (respects Tier-2 locked groups)
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(() => {
    if (!isTier2) return 0;
    const locked = new Set(initialData.sectionState?.lockedGroups || []);
    const activeGroup =
      initialData.sectionState?.timerGroups?.[initialData.sectionState?.activeGroupIdx ?? 0]?.key;
    const matchIdx = sections.findIndex((s) => s.timerGroupKey === activeGroup);
    if (matchIdx >= 0) return matchIdx;
    const firstUnlocked = sections.findIndex(
      (s) => !s.timerGroupKey || !locked.has(s.timerGroupKey)
    );
    return Math.max(0, firstUnlocked);
  });

  const [activeQuestionIdx, setActiveQuestionIdx] = useState<number>(0);
  const [paletteCollapsed, setPaletteCollapsed] = useState<boolean>(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState<boolean>(false);
  const [questionPaperOpen, setQuestionPaperOpen] = useState<boolean>(false);
  const [instructionsOpen, setInstructionsOpen] = useState<boolean>(false);
  const [submitModalOpen, setSubmitModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [advancingSection, setAdvancingSection] = useState<boolean>(false);

  const isSubmittingRef = useRef<boolean>(false);
  const questionEnteredAtRef = useRef<number>(Date.now());

  // Initialize local response map
  const [responses, setResponses] = useState<Record<string, LocalQuestionEntry>>(() => {
    const map: Record<string, LocalQuestionEntry> = {};
    for (const sec of sections) {
      for (const qId of sec.questionIds) {
        const saved = initialData.responses?.[qId];
        map[qId] = {
          selectedIdx:
            saved && typeof saved.selectedIdx === 'number' ? saved.selectedIdx : null,
          state: saved?.state || 'not_visited',
          timeSpentSec: Number(saved?.timeSpentSec) || 0,
        };
      }
    }
    // Mark very first question as visited -> not_answered if still not_visited
    const firstQ = sections[0]?.questionIds[0];
    if (firstQ && map[firstQ]?.state === 'not_visited') {
      map[firstQ] = { ...map[firstQ]!, state: 'not_answered' };
    }
    return map;
  });

  const responsesRef = useRef(responses);
  useEffect(() => {
    responsesRef.current = responses;
  }, [responses]);

  const currentSection = sections[activeSectionIdx] || sections[0]!;
  const currentQIds = currentSection?.questionIds || [];
  const currentQId = currentQIds[activeQuestionIdx] || currentQIds[0] || '';
  const currentQuestion = questionsById[currentQId];

  // Uncommitted radio draft while viewing current question (matches TCS iON flow)
  const [draftOption, setDraftOption] = useState<number | null>(
    () => responses[currentQId]?.selectedIdx ?? null
  );

  // Global & per-question index mapping
  const globalQuestionOffset = useMemo(() => {
    let offset = 0;
    for (let i = 0; i < activeSectionIdx; i++) {
      offset += sections[i]?.questionIds.length || 0;
    }
    return offset + activeQuestionIdx + 1;
  }, [sections, activeSectionIdx, activeQuestionIdx]);

  // Helper to commit accumulated time on current question before switching
  const flushTimeForQuestion = useCallback((): number => {
    const elapsed = Math.max(0, Math.round((Date.now() - questionEnteredAtRef.current) / 1000));
    questionEnteredAtRef.current = Date.now();
    return elapsed;
  }, []);

  const persistSingleQuestion = useCallback(
    async (qId: string, entry: LocalQuestionEntry) => {
      try {
        const token = await getToken();
        if (!token) return;
        await api.saveSscAnswer(token, attemptId, {
          questionId: qId,
          selectedIdx: entry.selectedIdx,
          state: entry.state,
          timeSpentSec: entry.timeSpentSec,
        });
      } catch {
        // Non-blocking; full map also submitted on finalize
      }
    },
    [attemptId, getToken]
  );

  const navigateToQuestion = useCallback(
    (targetSecIdx: number, targetQIdx: number) => {
      const targetSec = sections[targetSecIdx];
      if (!targetSec) return;

      // In Tier 2, block clicking sections belonging to locked or future timer groups
      if (isTier2) {
        const groups = sectionState?.timerGroups || [];
        const activeGroup = groups[sectionState?.activeGroupIdx ?? 0]?.key;
        if (targetSec.timerGroupKey && targetSec.timerGroupKey !== activeGroup) {
          toast.info('Locked section: switch only within your active Tier 2 section timer.');
          return;
        }
      }

      const prevQId = currentQId;
      const deltaSec = prevQId ? flushTimeForQuestion() : 0;

      const nextQId = targetSec.questionIds[targetQIdx] || '';

      setResponses((prev) => {
        const next = { ...prev };
        if (prevQId && next[prevQId]) {
          next[prevQId] = {
            ...next[prevQId]!,
            timeSpentSec: next[prevQId]!.timeSpentSec + deltaSec,
          };
        }
        if (nextQId && next[nextQId]?.state === 'not_visited') {
          next[nextQId] = { ...next[nextQId]!, state: 'not_answered' };
        }
        return next;
      });

      setActiveSectionIdx(targetSecIdx);
      setActiveQuestionIdx(targetQIdx);
      setDraftOption(responsesRef.current[nextQId]?.selectedIdx ?? null);
    },
    [sections, isTier2, sectionState, currentQId, flushTimeForQuestion]
  );

  const handleFinalizeSubmit = useCallback(
    async (reason: 'COMPLETED' | 'TIME_UP' | 'AUTO_SUBMITTED_CHEAT') => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setSubmitting(true);

      try {
        const deltaSec = currentQId ? flushTimeForQuestion() : 0;
        const snapshot = { ...responsesRef.current };
        if (currentQId && snapshot[currentQId]) {
          snapshot[currentQId] = {
            ...snapshot[currentQId]!,
            timeSpentSec: snapshot[currentQId]!.timeSpentSec + deltaSec,
          };
        }

        const token = await getToken();
        if (!token) throw new Error('Session expired');

        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => {});
        }

        const review = await api.submitSscAttempt(token, attemptId, {
          reason,
          responses: snapshot,
        });
        onFinished(review);
      } catch (err: any) {
        isSubmittingRef.current = false;
        setSubmitting(false);
        toast.error(err?.message || 'Submission failed, please retry immediately');
      }
    },
    [attemptId, currentQId, flushTimeForQuestion, getToken, onFinished]
  );

  const handleAdvanceTier2 = useCallback(
    async (autoFromExpiry = false) => {
      if (advancingSection || isSubmittingRef.current) return;
      setAdvancingSection(true);
      try {
        const token = await getToken();
        if (!token) throw new Error('Session expired');
        const res = await api.advanceSscTier2Section(token, attemptId);

        if ((res as any).attempt || res.autoSubmitted) {
          // Last section finished -> review returned
          if (document.fullscreenElement) {
            await document.exitFullscreen().catch(() => {});
          }
          const review = await api.getSscAttemptReview(token, attemptId);
          onFinished(review);
          return;
        }

        if (res.sectionState) {
          setSectionState(res.sectionState);
          const nextGroup =
            res.sectionState.timerGroups?.[res.sectionState.activeGroupIdx ?? 0];
          const firstMatchSecIdx = sections.findIndex(
            (s) => s.timerGroupKey === nextGroup?.key
          );
          if (firstMatchSecIdx >= 0) {
            navigateToQuestion(firstMatchSecIdx, 0);
          }
          if (nextGroup) {
            const newSecExp = Date.now() + nextGroup.durationSeconds * 1000;
            setSectionExpiresAtMs(newSecExp);
            setSectionRemainingSec(nextGroup.durationSeconds);
          }
        }
        if (typeof res.serverRemainingMs === 'number') {
          setExpiresAtMs(Date.now() + res.serverRemainingMs);
        }
        toast.success(
          autoFromExpiry
            ? 'Section time elapsed — moved automatically to the next Tier 2 section.'
            : 'Section locked. Proceed to the next section.'
        );
      } catch (err: any) {
        toast.error(err?.message || 'Could not advance section');
      } finally {
        setAdvancingSection(false);
      }
    },
    [advancingSection, attemptId, getToken, navigateToQuestion, onFinished, sections]
  );

  // Unstoppable ticking countdown synced cleanly against server deadline
  useEffect(() => {
    const tick = setInterval(() => {
      if (isSubmittingRef.current) return;
      const left = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
      setRemainingSec(left);

      if (sectionExpiresAtMs !== null) {
        const secLeft = Math.max(0, Math.ceil((sectionExpiresAtMs - Date.now()) / 1000));
        setSectionRemainingSec(secLeft);
        if (secLeft <= 0 && !advancingSection) {
          const groups = sectionState?.timerGroups || [];
          const idx = sectionState?.activeGroupIdx ?? 0;
          if (idx + 1 >= groups.length) {
            handleFinalizeSubmit('TIME_UP');
          } else {
            handleAdvanceTier2(true);
          }
          return;
        }
      }

      if (left <= 0) {
        handleFinalizeSubmit('TIME_UP');
      }
    }, 1000);

    return () => clearInterval(tick);
  }, [
    advancingSection,
    expiresAtMs,
    handleAdvanceTier2,
    handleFinalizeSubmit,
    sectionExpiresAtMs,
    sectionState,
  ]);

  const handleCheatAutoSubmit = useCallback(
    async (review?: SscAttemptReviewResponse) => {
      toast.error('Exam auto-submitted due to exceeding 2 proctoring warnings.');
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }
      if (review) {
        onFinished(review);
        return;
      }
      try {
        const token = await getToken();
        if (token) {
          const fetched = await api.getSscAttemptReview(token, attemptId);
          onFinished(fetched);
        }
      } catch {
        // Retry once cleanly
      }
    },
    [attemptId, getToken, onFinished]
  );

  const proctoring = useExamProctoring({
    attemptId,
    enabled: true,
    initialViolationsCount: initialData.attempt.violationsCount,
    getToken,
    isSubmittingRef,
    onAutoSubmitByCheat: handleCheatAutoSubmit,
  });

  // ── Core TCS iON Question Action Buttons ───────────────────────
  const advanceAfterAction = useCallback(() => {
    if (activeQuestionIdx + 1 < currentQIds.length) {
      navigateToQuestion(activeSectionIdx, activeQuestionIdx + 1);
      return;
    }
    // In Tier 1 or same Tier-2 group, advance smoothly into next unlocked section's Q1
    for (let sIdx = activeSectionIdx + 1; sIdx < sections.length; sIdx++) {
      const cand = sections[sIdx]!;
      if (!isTier2) {
        navigateToQuestion(sIdx, 0);
        return;
      }
      const activeGrp =
        sectionState?.timerGroups?.[sectionState?.activeGroupIdx ?? 0]?.key;
      if (cand.timerGroupKey === activeGrp) {
        navigateToQuestion(sIdx, 0);
        return;
      }
    }
  }, [
    activeQuestionIdx,
    activeSectionIdx,
    currentQIds.length,
    isTier2,
    navigateToQuestion,
    sectionState,
    sections,
  ]);

  function handleSaveAndNext() {
    if (!currentQId) return;
    const deltaSec = flushTimeForQuestion();
    const prevEntry = responses[currentQId] || {
      selectedIdx: null,
      state: 'not_answered',
      timeSpentSec: 0,
    };

    const nextEntry: LocalQuestionEntry =
      draftOption !== null
        ? {
            selectedIdx: draftOption,
            state: 'answered',
            timeSpentSec: prevEntry.timeSpentSec + deltaSec,
          }
        : {
            selectedIdx: null,
            state: 'not_answered',
            timeSpentSec: prevEntry.timeSpentSec + deltaSec,
          };

    setResponses((prev) => ({ ...prev, [currentQId]: nextEntry }));
    persistSingleQuestion(currentQId, nextEntry);
    advanceAfterAction();
  }

  function handleMarkForReviewAndNext() {
    if (!currentQId) return;
    const deltaSec = flushTimeForQuestion();
    const prevEntry = responses[currentQId] || {
      selectedIdx: null,
      state: 'not_answered',
      timeSpentSec: 0,
    };

    // Official rule: option picked -> purple+green tick (evaluated); no option -> purple only (NOT evaluated)
    const nextEntry: LocalQuestionEntry =
      draftOption !== null
        ? {
            selectedIdx: draftOption,
            state: 'answered_marked',
            timeSpentSec: prevEntry.timeSpentSec + deltaSec,
          }
        : {
            selectedIdx: null,
            state: 'marked',
            timeSpentSec: prevEntry.timeSpentSec + deltaSec,
          };

    setResponses((prev) => ({ ...prev, [currentQId]: nextEntry }));
    persistSingleQuestion(currentQId, nextEntry);
    advanceAfterAction();
  }

  function handleClearResponse() {
    if (!currentQId) return;
    const deltaSec = flushTimeForQuestion();
    const prevEntry = responses[currentQId] || {
      selectedIdx: null,
      state: 'not_answered',
      timeSpentSec: 0,
    };
    const nextEntry: LocalQuestionEntry = {
      selectedIdx: null,
      state: 'not_answered',
      timeSpentSec: prevEntry.timeSpentSec + deltaSec,
    };
    setDraftOption(null);
    setResponses((prev) => ({ ...prev, [currentQId]: nextEntry }));
    persistSingleQuestion(currentQId, nextEntry);
  }

  // Palette summary counts for active section + whole test
  const activeSectionCounts = useMemo(() => {
    const counts: Record<SscPaletteState, number> = {
      not_visited: 0,
      not_answered: 0,
      answered: 0,
      marked: 0,
      answered_marked: 0,
    };
    for (const qId of currentQIds) {
      const st = responses[qId]?.state || 'not_visited';
      counts[st] += 1;
    }
    return counts;
  }, [currentQIds, responses]);

  const submitSummary = useMemo(() => {
    return sections.map((sec) => {
      let answered = 0;
      let notAnswered = 0;
      let markedOnly = 0;
      let answeredMarked = 0;
      let notVisited = 0;

      for (const qId of sec.questionIds) {
        const st = responses[qId]?.state || 'not_visited';
        if (st === 'answered') answered++;
        else if (st === 'not_answered') notAnswered++;
        else if (st === 'marked') markedOnly++;
        else if (st === 'answered_marked') answeredMarked++;
        else notVisited++;
      }

      return {
        label: sec.label,
        total: sec.questionIds.length,
        evaluated: answered + answeredMarked,
        answered,
        answeredMarked,
        markedOnly,
        notAnswered,
        notVisited,
      };
    });
  }, [sections, responses]);

  const activeTier2Group =
    isTier2 && sectionState?.timerGroups
      ? sectionState.timerGroups[sectionState.activeGroupIdx ?? 0]
      : null;

  const urgentTime =
    (sectionRemainingSec !== null ? sectionRemainingSec : remainingSec) < 300;

  return (
    <div
      data-testid="ssc-cbt-terminal"
      className="fixed inset-0 z-50 flex flex-col bg-[#f4f6fa] text-slate-900 select-none overflow-hidden"
    >
      {/* Top SSC Examination Header */}
      <header className="flex items-center justify-between gap-3 bg-[#1e3a8a] text-white px-4 py-2.5 shadow shrink-0">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-blue-200 font-semibold">
            {initialData.attempt.tier === 'TIER_1' ? 'SSC CGL TIER-I CBT' : 'SSC CGL TIER-II CBT'}
          </p>
          <h1 className="text-xs sm:text-sm font-bold truncate">
            {initialData.attempt.title}
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setQuestionPaperOpen(true)}
            className="hidden md:inline-flex items-center gap-1.5 rounded bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            Question Paper
          </button>
          <button
            type="button"
            onClick={() => setInstructionsOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-xs font-medium transition-colors"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Instructions
          </button>

          {!proctoring.isFullscreen && (
            <button
              type="button"
              onClick={proctoring.enterFullscreen}
              className="inline-flex items-center gap-1 rounded bg-amber-500 text-slate-950 px-2.5 py-1.5 text-xs font-bold animate-pulse"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Fullscreen
            </button>
          )}

          {/* Unstoppable Countdown Timer */}
          <div
            data-testid="ssc-exam-timer"
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 font-mono text-xs sm:text-sm font-bold shadow-inner ${
              urgentTime
                ? 'bg-red-600 text-white animate-pulse'
                : 'bg-slate-950/75 text-emerald-300 border border-white/15'
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" />
            <div className="leading-tight">
              <span className="block text-[9px] font-sans uppercase tracking-wider opacity-80">
                {activeTier2Group ? activeTier2Group.label : 'Time Left'}
              </span>
              <span>
                {formatClock(sectionRemainingSec !== null ? sectionRemainingSec : remainingSec)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Horizontal Section Bar */}
      <div className="flex items-center justify-between gap-2 bg-[#e2e8f0] border-b border-slate-300 px-3 sm:px-4 py-1.5 overflow-x-auto shrink-0">
        <div className="flex items-center gap-1.5">
          {sections.map((sec, idx) => {
            const isActive = idx === activeSectionIdx;
            const lockedGroups = new Set(sectionState?.lockedGroups || []);
            const isGroupLocked =
              isTier2 &&
              sec.timerGroupKey &&
              (lockedGroups.has(sec.timerGroupKey) ||
                sec.timerGroupKey !== activeTier2Group?.key);

            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => navigateToQuestion(idx, 0)}
                disabled={Boolean(isGroupLocked)}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#2563eb] text-white shadow-sm'
                    : isGroupLocked
                      ? 'bg-slate-200/70 text-slate-400 cursor-not-allowed border border-slate-300'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'
                }`}
              >
                {isGroupLocked && <Lock className="h-3 w-3" />}
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {activeTier2Group && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={advancingSection}
            onClick={() => handleAdvanceTier2(false)}
            className="h-7 text-[11px] bg-amber-50 border-amber-400 text-amber-900 hover:bg-amber-100 shrink-0"
          >
            {sectionState.activeGroupIdx === (sectionState.timerGroups?.length || 1) - 1
              ? 'Finish Final Section'
              : 'Lock Section & Proceed ->'}
          </Button>
        )}
      </div>

      {/* Main Split Workspace: Left Question Panel + Right Palette Sidebar */}
      <div className="flex flex-1 min-h-0 relative overflow-hidden">
        {/* Left: Question Reading & Options */}
        <main className="flex-1 flex flex-col min-w-0 bg-white border-r border-slate-300">
          {/* Question Sub-bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 shrink-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900">
              <span>Question No. {globalQuestionOffset}</span>
              <span className="text-[11px] font-medium text-slate-500">
                ({activeQuestionIdx + 1} of {currentQIds.length} in section)
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <span className="rounded bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5">
                +{currentSection.marksPositive.toFixed(2)} Marks
              </span>
              <span className="rounded bg-red-100 text-red-800 border border-red-300 px-2 py-0.5">
                -{currentSection.marksNegative.toFixed(2)} Negative
              </span>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(true)}
                className="lg:hidden rounded bg-blue-600 text-white px-2.5 py-0.5 font-semibold"
              >
                Palette ({activeQuestionIdx + 1}/{currentQIds.length})
              </button>
            </div>
          </div>

          {/* Question Body & MCQ Options (Split Pane for Segregated Passages) */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5">
            {currentQuestion ? (
              <div
                className={
                  currentQuestion.passageText
                    ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 h-full'
                    : 'space-y-6'
                }
              >
                {currentQuestion.passageText && (
                  <div className="lg:col-span-6 rounded-lg border border-slate-300 bg-slate-50/80 p-4 sm:p-5 space-y-2.5 lg:max-h-[65vh] lg:overflow-y-auto">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800">
                        {currentQuestion.topicTag || 'Comprehension Passage'}
                      </span>
                      <span className="text-[10.5px] font-medium text-slate-500">
                        Linked Passage Set
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap font-normal">
                      {currentQuestion.passageText}
                    </p>
                  </div>
                )}

                <div className={currentQuestion.passageText ? 'lg:col-span-6 space-y-5' : 'space-y-6'}>
                  <SscQuestionContent
                    text={currentQuestion.passagePrompt || currentQuestion.questionText}
                    tone="exam"
                    className="text-sm sm:text-base text-slate-900 leading-relaxed font-medium"
                  />

                  {currentQuestion.imageUrl && (
                    <div className="rounded border border-slate-200 bg-slate-50 p-3 inline-block max-w-full">
                      <img
                        src={currentQuestion.imageUrl}
                        alt={`Question ${globalQuestionOffset} figure`}
                        className="max-h-72 object-contain"
                      />
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1 max-w-3xl">
                    {currentQuestion.options.map((opt, optIdx) => {
                      const isSelected = draftOption === optIdx;
                      return (
                        <label
                          key={optIdx}
                          data-testid={`ssc-option-${optIdx}`}
                          className={`flex items-start gap-3 rounded-lg border p-3.5 text-sm cursor-pointer transition-all ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/90 ring-1 ring-blue-600 text-slate-950 font-medium'
                              : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q_${currentQId}`}
                            checked={isSelected}
                            onChange={() => setDraftOption(optIdx)}
                            className="mt-1 h-4 w-4 accent-blue-700 shrink-0"
                          />
                          <span className="leading-snug">
                            <strong className="mr-2 text-slate-500">
                              ({String.fromCharCode(65 + optIdx)})
                            </strong>
                            {opt}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No question available in this section.</p>
            )}
          </div>

          {/* Sticky Exam Action Bar */}
          <footer className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-100 border-t border-slate-300 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleMarkForReviewAndNext}
                data-testid="ssc-mark-review-btn"
                className="bg-violet-600 hover:bg-violet-700 text-white border-violet-700 text-xs h-9"
              >
                Mark for Review &amp; Next
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleClearResponse}
                data-testid="ssc-clear-btn"
                className="bg-white hover:bg-slate-50 text-slate-800 border-slate-400 text-xs h-9"
              >
                Clear Response
              </Button>
              {activeQuestionIdx > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigateToQuestion(activeSectionIdx, activeQuestionIdx - 1)}
                  className="bg-white hover:bg-slate-50 text-slate-800 border-slate-400 text-xs h-9"
                >
                  Previous
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={handleSaveAndNext}
                data-testid="ssc-save-next-btn"
                className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold h-9 px-5"
              >
                Save &amp; Next
              </Button>
              <Button
                type="button"
                onClick={() => setSubmitModalOpen(true)}
                data-testid="ssc-open-submit-btn"
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold h-9 px-5"
              >
                Submit Test
              </Button>
            </div>
          </footer>
        </main>

        {/* Collapse Handle */}
        <button
          type="button"
          onClick={() => setPaletteCollapsed((p) => !p)}
          aria-label={paletteCollapsed ? 'Show Question Palette' : 'Hide Question Palette'}
          className="hidden lg:flex items-center justify-center w-4 bg-slate-200 hover:bg-slate-300 border-r border-slate-300 text-slate-700 shrink-0"
        >
          {paletteCollapsed ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        {mobilePaletteOpen && (
          <div
            className="fixed inset-0 z-[60] bg-slate-950/50 lg:hidden"
            onClick={() => setMobilePaletteOpen(false)}
          />
        )}

        {/* Right: Candidate Info, 5-State Legend & Question Palette */}
        {(!paletteCollapsed || mobilePaletteOpen) && (
          <aside
            className={
              mobilePaletteOpen
                ? 'fixed inset-y-0 right-0 z-[65] flex w-80 max-w-[85vw] flex-col bg-[#eff4fb] shadow-2xl border-l border-slate-300 overflow-hidden lg:static lg:shadow-none lg:border-l-0'
                : 'hidden lg:flex w-80 xl:w-[340px] flex-col bg-[#eff4fb] shrink-0 overflow-hidden'
            }
          >
            {/* Candidate Box + Proctoring Strike Counter */}
            <div className="flex items-center justify-between gap-2 p-3.5 bg-white border-b border-slate-300">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{candidateName}</p>
                  <p className="text-[10.5px] text-slate-500">Category: General (UR)</p>
                </div>
              </div>

              <span
                data-testid="ssc-warnings-badge"
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10.5px] font-bold border ${
                  proctoring.violationsCount === 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : proctoring.violationsCount === 1
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-red-100 text-red-800 border-red-300'
                }`}
              >
                <ShieldAlert className="h-3 w-3" />
                Warn: {proctoring.violationsCount}/2
              </span>
            </div>

            {/* 5-State Palette Legend */}
            <div className="grid grid-cols-2 gap-x-2 gap-y-2 p-3 border-b border-slate-300 bg-white/80 text-[11px]">
              <div className="flex items-center gap-2">
                <PaletteStatusBadge state="answered" label={activeSectionCounts.answered} size="sm" />
                <span className="text-slate-700">Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteStatusBadge state="not_answered" label={activeSectionCounts.not_answered} size="sm" />
                <span className="text-slate-700">Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteStatusBadge state="not_visited" label={activeSectionCounts.not_visited} size="sm" />
                <span className="text-slate-700">Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteStatusBadge state="marked" label={activeSectionCounts.marked} size="sm" />
                <span className="text-slate-700">Marked</span>
              </div>
              <div className="flex items-center gap-2 col-span-2">
                <PaletteStatusBadge
                  state="answered_marked"
                  label={activeSectionCounts.answered_marked}
                  size="sm"
                />
                <span className="text-slate-700 leading-tight">
                  Answered &amp; Marked for Review (Evaluated)
                </span>
              </div>
            </div>

            {/* Section Palette Header */}
            <div className="bg-[#2563eb] text-white px-3.5 py-2 text-xs font-bold flex items-center justify-between">
              <span>{currentSection.label} — Choose a Question</span>
              {mobilePaletteOpen && (
                <button
                  type="button"
                  onClick={() => setMobilePaletteOpen(false)}
                  className="lg:hidden rounded p-0.5 hover:bg-white/20"
                  aria-label="Close palette"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Question Palette Grid */}
            <div className="flex-1 overflow-y-auto p-3.5">
              <div className="grid grid-cols-5 gap-2.5 justify-items-center">
                {currentQIds.map((qId, idx) => {
                  const st = responses[qId]?.state || 'not_visited';
                  return (
                    <button
                      key={qId}
                      type="button"
                      onClick={() => {
                        navigateToQuestion(activeSectionIdx, idx);
                        setMobilePaletteOpen(false);
                      }}
                      aria-label={`Jump to question ${idx + 1}`}
                      className="focus:outline-none"
                    >
                      <PaletteStatusBadge
                        state={st}
                        label={idx + 1}
                        isCurrent={idx === activeQuestionIdx}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Proctoring Warning Modal (Strike 1 & Strike 2) */}
      {proctoring.warningModalOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          data-testid="ssc-proctor-warning-modal"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
        >
          <div className="max-w-md w-full rounded-xl border-2 border-red-500 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold">
                  Proctoring Warning {proctoring.violationsCount} of 2
                </h3>
                <p className="text-xs text-red-600 font-medium">
                  Detected: {proctoring.lastReason.replace(/_/g, ' ')}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              {proctoring.violationsCount === 1
                ? 'Tab switching, exiting fullscreen, or copying exam content is strictly prohibited. You have 1 warning remaining.'
                : 'CRITICAL FINAL WARNING (2/2): Any further tab switch, focus loss, or fullscreen exit will IMMEDIATELY auto-submit your exam.'}
            </p>

            <Button
              type="button"
              onClick={proctoring.dismissAndResume}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold"
            >
              Return to Fullscreen Exam
            </Button>
          </div>
        </div>
      )}

      {/* Question Paper Modal */}
      {questionPaperOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4">
          <div className="bg-white rounded-xl border border-slate-300 max-w-3xl w-full max-h-[82vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">
                Complete Section View — {currentSection.label}
              </h3>
              <button
                type="button"
                onClick={() => setQuestionPaperOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs sm:text-sm">
              {currentQIds.map((qId, idx) => {
                const q = questionsById[qId];
                if (!q) return null;
                return (
                  <div key={qId} className="border-b border-slate-200 pb-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-slate-900">
                        Q.{idx + 1}: {q.questionText}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuestionPaperOpen(false);
                          navigateToQuestion(activeSectionIdx, idx);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 shrink-0 hover:underline"
                      >
                        <Eye className="h-3 w-3" />
                        Go to Q.{idx + 1}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Instructions Quick Modal */}
      {instructionsOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4">
          <div className="bg-white rounded-xl border border-slate-300 max-w-xl w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-bold text-sm text-slate-900">Exam Guidelines</h3>
              <button type="button" onClick={() => setInstructionsOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <ul className="text-xs text-slate-700 space-y-2 list-disc list-inside">
              <li>Marking: +{currentSection.marksPositive} for correct, -{currentSection.marksNegative} for wrong.</li>
              <li>Violet-only (Marked for Review without option) is NOT evaluated.</li>
              <li>Violet + Green Tick (Answered &amp; Marked for Review) IS evaluated.</li>
              <li>Max 2 proctoring warnings; the 3rd violation triggers immediate auto-submit.</li>
            </ul>
            <div className="text-right pt-2">
              <Button type="button" size="sm" onClick={() => setInstructionsOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Exam Summary Confirmation Modal */}
      {submitModalOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white rounded-xl border border-slate-300 max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
              Exam Summary — Confirm Final Submission
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-2.5 py-2 text-left">Section</th>
                    <th className="border border-slate-300 px-2 py-2 text-center">Qs</th>
                    <th className="border border-slate-300 px-2 py-2 text-center text-emerald-700">Answered</th>
                    <th className="border border-slate-300 px-2 py-2 text-center text-violet-700">Ans &amp; Marked</th>
                    <th className="border border-slate-300 px-2 py-2 text-center text-amber-700">Marked Only</th>
                    <th className="border border-slate-300 px-2 py-2 text-center text-red-700">Not Ans</th>
                    <th className="border border-slate-300 px-2 py-2 text-center text-slate-600">Not Visited</th>
                  </tr>
                </thead>
                <tbody>
                  {submitSummary.map((row) => (
                    <tr key={row.label}>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-medium">{row.label}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{row.total}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-emerald-700">
                        {row.answered}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-violet-700">
                        {row.answeredMarked}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{row.markedOnly}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{row.notAnswered}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{row.notVisited}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-600">
              Note: Only Green (<strong>Answered</strong>) and Purple+Tick (<strong>Answered &amp; Marked for Review</strong>) count toward your score.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setSubmitModalOpen(false)}
                className="bg-white border-slate-300 text-slate-700"
              >
                No, Return to Test
              </Button>
              <Button
                type="button"
                disabled={submitting}
                onClick={() => handleFinalizeSubmit('COMPLETED')}
                data-testid="ssc-confirm-submit-btn"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {submitting ? 'Submitting & Grading...' : 'Yes, Submit Final Test'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
