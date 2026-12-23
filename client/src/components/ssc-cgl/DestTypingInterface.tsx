'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, SscActiveExamPayload, SscAttemptReviewResponse } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { useExamProctoring } from '@/components/ssc-cgl/useExamProctoring';
import { AlertTriangle, Clock, Keyboard, ShieldAlert, UserCheck } from 'lucide-react';
import { toast } from 'sonner';

interface DestTypingInterfaceProps {
  initialData: SscActiveExamPayload;
  candidateName: string;
  getToken: () => Promise<string | null>;
  onFinished: (review: SscAttemptReviewResponse) => void;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function DestTypingInterface({
  initialData,
  candidateName,
  getToken,
  onFinished,
}: DestTypingInterfaceProps) {
  const attemptId = initialData.attempt.id;
  const passage = initialData.sectionState.destPassage!;
  const [typedText, setTypedText] = useState<string>(
    String(initialData.responses?.typedText || '')
  );
  const [expiresAtMs] = useState<number>(
    () => Date.now() + initialData.attempt.serverRemainingMs
  );
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    Math.ceil(initialData.attempt.serverRemainingMs / 1000)
  );
  const [submitting, setSubmitting] = useState(false);

  const isSubmittingRef = useRef(false);
  const typedRef = useRef(typedText);
  useEffect(() => {
    typedRef.current = typedText;
  }, [typedText]);

  const handleFinalize = useCallback(
    async (reason: 'COMPLETED' | 'TIME_UP' | 'AUTO_SUBMITTED_CHEAT') => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setSubmitting(true);

      try {
        const token = await getToken();
        if (!token) throw new Error('Not authenticated');
        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => {});
        }
        const elapsed = Math.max(
          1,
          initialData.attempt.durationSeconds - remainingSec
        );
        const review = await api.submitSscAttempt(token, attemptId, {
          reason,
          responses: { typedText: typedRef.current, elapsedSeconds: elapsed },
        });
        onFinished(review);
      } catch (err: any) {
        isSubmittingRef.current = false;
        setSubmitting(false);
        toast.error(err?.message || 'Failed to submit DEST typing test');
      }
    },
    [attemptId, getToken, initialData.attempt.durationSeconds, onFinished, remainingSec]
  );

  // Sync typing draft every 8 seconds
  useEffect(() => {
    const syncTimer = setInterval(async () => {
      if (isSubmittingRef.current) return;
      try {
        const token = await getToken();
        if (!token) return;
        await api.saveSscAnswer(token, attemptId, {
          typedText: typedRef.current,
          elapsedSeconds: Math.max(
            0,
            Math.round((Date.now() - (expiresAtMs - initialData.attempt.durationSeconds * 1000)) / 1000)
          ),
        });
      } catch {
        // Silent retry next tick
      }
    }, 8000);
    return () => clearInterval(syncTimer);
  }, [attemptId, expiresAtMs, getToken, initialData.attempt.durationSeconds]);

  useEffect(() => {
    const tick = setInterval(() => {
      if (isSubmittingRef.current) return;
      const left = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0) {
        handleFinalize('TIME_UP');
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [expiresAtMs, handleFinalize]);

  const handleCheatAutoSubmit = useCallback(
    async (review?: SscAttemptReviewResponse) => {
      toast.error('DEST test auto-submitted due to exceeding 2 proctoring warnings.');
      if (review) {
        onFinished(review);
        return;
      }
      const token = await getToken();
      if (token) {
        onFinished(await api.getSscAttemptReview(token, attemptId));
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

  const keyDepressions = typedText.length;
  const elapsedMin = Math.max(
    0.1,
    (initialData.attempt.durationSeconds - remainingSec) / 60
  );
  const liveGrossWpm = Math.round(keyDepressions / 5 / elapsedMin);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#f4f6fa] text-slate-900 overflow-hidden">
      <header className="flex items-center justify-between bg-[#1e3a8a] text-white px-5 py-3 shadow shrink-0">
        <div className="flex items-center gap-2.5">
          <Keyboard className="h-5 w-5 text-blue-200" />
          <div>
            <p className="text-[10px] uppercase tracking-wider text-blue-200 font-semibold">
              SSC CGL TIER-II · SECTION III MODULE 2 (DEST)
            </p>
            <h1 className="text-sm font-bold">{passage.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded text-xs">
            <UserCheck className="h-3.5 w-3.5" />
            {candidateName}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-bold ${
              proctoring.violationsCount > 0 ? 'bg-red-600 text-white' : 'bg-white/15 text-white'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Warn: {proctoring.violationsCount}/2
          </span>
          <div className="flex items-center gap-1.5 rounded bg-slate-950/75 text-emerald-300 font-mono text-sm font-bold px-3 py-1">
            <Clock className="h-4 w-4" />
            {formatClock(remainingSec)}
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 flex flex-col gap-4 min-h-0">
        {/* Live Telemetry Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs">
          <div className="flex items-center gap-4">
            <span>
              Key Depressions:{' '}
              <strong className="text-blue-700 font-mono">
                {keyDepressions} / {passage.targetKeyDepressions}
              </strong>
            </span>
            <span>
              Gross Speed: <strong className="text-emerald-700">{liveGrossWpm} WPM</strong>
            </span>
          </div>
          <span className="text-slate-500">
            UR Qualifying Norm: Error ≤ 20% &amp; ~2000 key depressions in 15 min
          </span>
        </div>

        {/* Source Passage (Protected from copy) */}
        <div className="flex-1 min-h-0 rounded-lg border border-slate-300 bg-white p-4 overflow-y-auto select-none">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Master Passage (Type exactly as shown below)
          </p>
          <p className="font-mono text-sm sm:text-[15px] leading-relaxed text-slate-900">
            {passage.text}
          </p>
        </div>

        {/* Typing Input Box */}
        <div className="flex-1 min-h-0 flex flex-col rounded-lg border border-slate-300 bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Candidate Typing Area (Copy / Paste Disabled)
          </p>
          <textarea
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            placeholder="Start typing the passage word-for-word here..."
            className="flex-1 w-full resize-none rounded border border-slate-300 bg-slate-50 p-3 font-mono text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex justify-end pt-3">
            <Button
              type="button"
              disabled={submitting}
              onClick={() => handleFinalize('COMPLETED')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {submitting ? 'Calculating Speed & Errors...' : 'Submit DEST Test'}
            </Button>
          </div>
        </div>
      </div>

      {proctoring.warningModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4">
          <div className="max-w-md w-full rounded-xl border-2 border-red-500 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-red-700 font-bold">
              <AlertTriangle className="h-5 w-5" />
              Proctoring Warning {proctoring.violationsCount} of 2
            </div>
            <p className="text-sm text-slate-700">
              Leaving fullscreen or switching tabs is prohibited. Violation 3 triggers immediate auto-submit.
            </p>
            <Button
              type="button"
              onClick={proctoring.dismissAndResume}
              className="w-full bg-red-600 hover:bg-red-700 text-white"
            >
              Return to Fullscreen DEST
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
