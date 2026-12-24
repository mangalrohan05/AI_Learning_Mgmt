'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, SscAttemptReviewResponse } from '@/lib/api';

export type ViolationReason =
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'FULLSCREEN_EXIT'
  | 'COPY_PASTE_ATTEMPT'
  | 'DEVTOOLS_SHORTCUT';

interface UseExamProctoringOptions {
  attemptId: string;
  enabled: boolean;
  initialViolationsCount?: number;
  getToken: () => Promise<string | null>;
  isSubmittingRef: React.MutableRefObject<boolean>;
  onAutoSubmitByCheat: (review?: any) => void;
  recordViolationFn?: (
    token: string,
    attemptId: string,
    reason: ViolationReason
  ) => Promise<{ autoSubmitted: boolean; violationsCount: number; attempt?: any }>;
}

export function useExamProctoring({
  attemptId,
  enabled,
  initialViolationsCount = 0,
  getToken,
  isSubmittingRef,
  onAutoSubmitByCheat,
  recordViolationFn = api.recordSscViolation,
}: UseExamProctoringOptions) {
  const [violationsCount, setViolationsCount] = useState(initialViolationsCount);
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [lastReason, setLastReason] = useState<ViolationReason>('TAB_SWITCH');
  const [isFullscreen, setIsFullscreen] = useState(true);

  const lastStrikeAtRef = useRef<number>(0);
  const hasEnteredFullscreenRef = useRef<boolean>(false);

  useEffect(() => {
    setViolationsCount(initialViolationsCount);
  }, [initialViolationsCount]);

  const enterFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      const docEl = document.documentElement as any;
      if (!document.fullscreenElement && docEl?.requestFullscreen) {
        await docEl.requestFullscreen();
        hasEnteredFullscreenRef.current = true;
        setIsFullscreen(true);
      }
    } catch {
      // Some environments block headless/untriggered fullscreen; proctoring still guards focus & visibility
    }
  }, []);

  const triggerViolation = useCallback(
    async (reason: ViolationReason) => {
      if (!enabled || isSubmittingRef.current) return;

      const now = Date.now();
      // Cooldown prevents blur + visibilitychange + fullscreen exit from double-counting one switch
      if (now - lastStrikeAtRef.current < 1200) return;
      lastStrikeAtRef.current = now;

      setLastReason(reason);

      try {
        const token = await getToken();
        if (!token) return;

        const res = await recordViolationFn(token, attemptId, reason);
        setViolationsCount(res.violationsCount);

        if (res.autoSubmitted) {
          isSubmittingRef.current = true;
          setWarningModalOpen(false);
          onAutoSubmitByCheat(res.attempt);
        } else {
          setWarningModalOpen(true);
        }
      } catch {
        // Fallback local increment so offline interruption still escalates safely
        setViolationsCount((prev) => {
          const next = prev + 1;
          if (next > 2) {
            onAutoSubmitByCheat();
          } else {
            setWarningModalOpen(true);
          }
          return next;
        });
      }
    },
    [attemptId, enabled, getToken, isSubmittingRef, onAutoSubmitByCheat]
  );

  useEffect(() => {
    if (!enabled) return;

    // Attempt initial fullscreen entry safely
    enterFullscreen();

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerViolation('TAB_SWITCH');
      }
    };

    const handleWindowBlur = () => {
      triggerViolation('WINDOW_BLUR');
    };

    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active && hasEnteredFullscreenRef.current && !isSubmittingRef.current) {
        triggerViolation('FULLSCREEN_EXIT');
      } else if (active) {
        hasEnteredFullscreenRef.current = true;
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      e.preventDefault();
      triggerViolation('COPY_PASTE_ATTEMPT');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      const blockedShortcut =
        e.key === 'F12' ||
        (isCtrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (isCtrlOrMeta && ['u', 'p', 'c'].includes(key));

      if (blockedShortcut) {
        e.preventDefault();
        e.stopPropagation();
        triggerViolation(
          key === 'c' && !e.shiftKey ? 'COPY_PASTE_ATTEMPT' : 'DEVTOOLS_SHORTCUT'
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [enabled, enterFullscreen, isSubmittingRef, triggerViolation]);

  const dismissAndResume = useCallback(async () => {
    setWarningModalOpen(false);
    await enterFullscreen();
  }, [enterFullscreen]);

  return {
    violationsCount,
    maxWarnings: 2,
    warningModalOpen,
    lastReason,
    isFullscreen,
    enterFullscreen,
    dismissAndResume,
  };
}
