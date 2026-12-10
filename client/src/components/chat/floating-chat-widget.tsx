'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api, Course, Material } from '@/lib/api';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { useActiveCourse } from '@/components/chat/active-course-context';
import { CourseChat } from '@/components/chat/CourseChat';
import { Markdown } from '@/components/ui/markdown';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  ArrowUpRight,
  BookOpenCheck,
  Flame,
  Loader2,
  Send,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

const GREET_STORAGE_KEY = 'ai_lms_mascot_greeted';
const STUDY_MODE_STORAGE_KEY = 'ai_lms_study_mode';

type MascotAnimation = 'hop' | 'wiggle' | 'twirl' | 'squish' | 'nod' | 'peek';
type EyeExpression = 'normal' | 'happy' | 'curious' | 'wink' | 'excited';

const ANIMATION_SEQUENCE: { anim: MascotAnimation; eye: EyeExpression }[] = [
  { anim: 'hop', eye: 'excited' },
  { anim: 'wiggle', eye: 'wink' },
  { anim: 'peek', eye: 'curious' },
  { anim: 'nod', eye: 'happy' },
  { anim: 'squish', eye: 'excited' },
  { anim: 'twirl', eye: 'happy' },
];

const ANIM_CLASS_MAP: Record<MascotAnimation, string> = {
  hop: 'animate-mascot-hop',
  wiggle: 'animate-mascot-wiggle',
  twirl: 'animate-mascot-twirl',
  squish: 'animate-mascot-squish',
  nod: 'animate-mascot-nod',
  peek: 'animate-mascot-peek',
};

const PROJECT_STARTERS = [
  'How do step-by-step lessons work?',
  'What files and audio formats can I upload?',
  'What does Study Mode do in this chat?',
];

interface HelperMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface CompanionBubble {
  id: number;
  text: string;
  mood: string;
}

function getPageContext(
  pathname: string | null,
  hasActiveCourse: boolean
): 'landing' | 'dashboard' | 'courses' | 'explore' | 'course' | 'auth' {
  if (hasActiveCourse) return 'course';
  if (!pathname || pathname === '/') return 'landing';
  if (pathname.startsWith('/sign-in') || pathname.startsWith('/sign-up')) return 'auth';
  if (pathname.startsWith('/dashboard/explore')) return 'explore';
  if (pathname.startsWith('/dashboard/courses/')) return 'course';
  if (pathname.startsWith('/dashboard/courses')) return 'courses';
  if (pathname.startsWith('/dashboard')) return 'dashboard';
  return 'landing';
}

function MascotEyes({
  offset,
  size = 'md',
  expression = 'normal',
}: {
  offset: { x: number; y: number };
  size?: 'sm' | 'md';
  expression?: EyeExpression;
}) {
  const eyeClass = size === 'sm' ? 'h-3.5 w-2.5' : 'h-[17px] w-[13px]';
  const pupilClass =
    expression === 'excited'
      ? size === 'sm'
        ? 'h-2 w-2'
        : 'h-2.5 w-2.5'
      : size === 'sm'
        ? 'h-1.5 w-1.5'
        : 'h-2 w-2';
  const glintClass = size === 'sm' ? 'h-0.5 w-0.5' : 'h-1 w-1';

  return (
    <div className="flex items-center justify-center gap-1.5 select-none" aria-hidden="true">
      {[0, 1].map((idx) => {
        const isWinkEye = expression === 'wink' && idx === 1;
        const isCuriousBoost = expression === 'curious' && idx === 0;
        const isHappySquint = expression === 'happy';

        return (
          <div
            key={idx}
            className={`${eyeClass} relative rounded-full flex items-center justify-center overflow-hidden transition-transform duration-200 ${
              isWinkEye
                ? '!h-1 bg-transparent border-b-2 border-[#faf8f3] rounded-none translate-y-[1px]'
                : `bg-[#faf8f3] shadow-inner animate-eye-blink ring-1 ring-emerald-950/25 ${
                    isCuriousBoost ? 'scale-110' : ''
                  } ${isHappySquint ? 'scale-y-75' : ''}`
            }`}
          >
            {!isWinkEye && (
              <>
                <span className="absolute inset-0 rounded-full bg-emerald-300/20 animate-eye-bubble pointer-events-none" />
                <span
                  className={`${pupilClass} relative rounded-full bg-[#091512] transition-transform duration-75 ease-out flex items-start justify-end p-[1px]`}
                  style={{
                    transform: `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0)`,
                  }}
                >
                  <span className={`${glintClass} rounded-full bg-white block`} />
                  {expression === 'excited' && (
                    <span className="absolute bottom-[1px] left-[1px] h-[2px] w-[2px] rounded-full bg-amber-200" />
                  )}
                </span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FloatingChatWidget() {
  const pathname = usePathname();
  const { getToken, isAuthenticated, isLoaded, isSignedIn, user } = useAppAuth();
  const { activeCourse } = useActiveCourse();

  const [open, setOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(false);
  const [studyMode, setStudyMode] = useState(false);
  const [studyModeHydrated, setStudyModeHydrated] = useState(false);

  const [activeAnim, setActiveAnim] = useState<MascotAnimation | null>(null);
  const [eyeExpression, setEyeExpression] = useState<EyeExpression>('normal');
  const [autoComment, setAutoComment] = useState<CompanionBubble | null>(null);
  const [pageVisible, setPageVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 });
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastAnimRef = useRef<MascotAnimation | null>(null);
  const recentCommentsRef = useRef<string[]>([]);

  // Project-scoped helper chat state
  const [helperMessages, setHelperMessages] = useState<HelperMessage[]>([]);
  const [helperInput, setHelperInput] = useState('');
  const [helperLoading, setHelperLoading] = useState(false);
  const helperEndRef = useRef<HTMLDivElement | null>(null);

  // Optional course picker when opening the widget outside a course page
  const [userCourses, setUserCourses] = useState<Course[]>([]);
  const [pickedCourseId, setPickedCourseId] = useState<string>('');
  const [pickedMaterials, setPickedMaterials] = useState<Material[]>([]);
  const [loadingPickedCourse, setLoadingPickedCourse] = useState(false);

  const greetingName = useMemo(() => {
    const rawFirst =
      user?.firstName?.trim() || user?.fullName?.trim()?.split(/\s+/)[0] || '';
    if (isSignedIn && rawFirst && rawFirst.toLowerCase() !== 'guest') {
      return rawFirst;
    }
    return 'Scholar';
  }, [isSignedIn, user]);

  // Hydrate persisted Study Mode preference & reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(STUDY_MODE_STORAGE_KEY);
      if (saved === '1') {
        setStudyMode(true);
      }
      const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      if (mq) {
        setReducedMotion(mq.matches);
        const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mq.addEventListener?.('change', listener);
        setStudyModeHydrated(true);
        return () => mq.removeEventListener?.('change', listener);
      }
    } catch {
      // Ignore storage failures cleanly
    }
    setStudyModeHydrated(true);
  }, []);

  // Track browser tab visibility so automated nudges pause when tab is inactive
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setPageVisible(document.visibilityState === 'visible');
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  // First-visit personalized wave ("Hi Rohan!" / "Hi Scholar!") once auth hydrates
  useEffect(() => {
    if (typeof window === 'undefined' || !isLoaded) return;
    try {
      const alreadyGreeted = window.localStorage.getItem(GREET_STORAGE_KEY);
      if (!alreadyGreeted) {
        window.localStorage.setItem(GREET_STORAGE_KEY, '1');
        const showTimer = window.setTimeout(() => setShowGreeting(true), 320);
        const hideTimer = window.setTimeout(() => setShowGreeting(false), 6200);
        return () => {
          window.clearTimeout(showTimer);
          window.clearTimeout(hideTimer);
        };
      }
    } catch {
      // Ignore storage access failures cleanly
    }
  }, [isLoaded]);

  // Trigger a single kinetic mascot beat safely
  const triggerMascotBurst = useCallback(
    (forced?: { anim: MascotAnimation; eye: EyeExpression }) => {
      if (studyMode || reducedMotion) return;
      const pool = ANIMATION_SEQUENCE.filter((item) => item.anim !== lastAnimRef.current);
      const chosen =
        forced || pool[Math.floor(Math.random() * pool.length)] || ANIMATION_SEQUENCE[0]!;
      lastAnimRef.current = chosen.anim;
      setActiveAnim(chosen.anim);
      setEyeExpression(chosen.eye);
    },
    [studyMode, reducedMotion]
  );

  // Reset active animation cleanly after its CSS duration completes
  useEffect(() => {
    if (!activeAnim) return;
    const t = window.setTimeout(() => {
      setActiveAnim(null);
      setEyeExpression('normal');
    }, 1150);
    return () => window.clearTimeout(t);
  }, [activeAnim]);

  // Toggle Study Mode (disables random animations & random AI comments immediately)
  const toggleStudyMode = useCallback(() => {
    setStudyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STUDY_MODE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage error
      }
      if (next) {
        setActiveAnim(null);
        setEyeExpression('normal');
        setAutoComment(null);
        toast.success('Study Mode on — playful nudges and mascot animations paused.');
      } else {
        toast.success('Buddy Mode on — spontaneous study nudges & animations active.');
      }
      return next;
    });
  }, []);

  // 1. Automated Random Animations at Random Times (disabled in Study Mode)
  useEffect(() => {
    if (!studyModeHydrated || studyMode || !pageVisible || reducedMotion) {
      setActiveAnim(null);
      setEyeExpression('normal');
      return;
    }

    let timeoutId: number | null = null;
    let firstCycle = true;

    const scheduleNextAnim = () => {
      const delayMs = firstCycle
        ? 4000 + Math.random() * 5000
        : 7500 + Math.random() * 11500;
      firstCycle = false;

      timeoutId = window.setTimeout(() => {
        triggerMascotBurst();
        scheduleNextAnim();
      }, delayMs);
    };

    scheduleNextAnim();

    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [studyModeHydrated, studyMode, pageVisible, reducedMotion, triggerMascotBurst]);

  const effectiveCourseId = activeCourse?.courseId || (pickedCourseId || null);
  const effectiveMaterials = activeCourse
    ? activeCourse.materials
    : pickedCourseId
      ? pickedMaterials
      : [];
  const effectiveCourseTitle = activeCourse
    ? activeCourse.courseTitle
    : userCourses.find((c) => c.id === pickedCourseId)?.title || 'Course';

  // 2. Automated AI Random Comments at Random Times (disabled in Study Mode)
  useEffect(() => {
    if (
      !studyModeHydrated ||
      !isLoaded ||
      studyMode ||
      !pageVisible ||
      showGreeting
    ) {
      return;
    }

    let cancelled = false;
    let timeoutId: number | null = null;
    let dismissId: number | null = null;
    let firstCycle = true;

    const scheduleNextNudge = (customDelayMs?: number) => {
      if (cancelled) return;
      const delayMs =
        customDelayMs ??
        (firstCycle
          ? 7000 + Math.random() * 6500
          : 24000 + Math.random() * 26000);
      firstCycle = false;

      timeoutId = window.setTimeout(async () => {
        if (cancelled) return;
        try {
          const res = await api.getAssistantNudge({
            userName: greetingName,
            courseTitle: effectiveCourseId ? effectiveCourseTitle : undefined,
            pageContext: getPageContext(pathname, Boolean(activeCourse)),
            recentComments: recentCommentsRef.current,
          });
          if (cancelled || !res?.comment) return;

          recentCommentsRef.current = [...recentCommentsRef.current, res.comment].slice(-6);
          setAutoComment({
            id: Date.now(),
            text: res.comment,
            mood: res.mood || 'teasy',
          });
          triggerMascotBurst({
            anim: res.mood === 'celebratory' ? 'hop' : res.mood === 'teasy' ? 'wiggle' : 'nod',
            eye: res.mood === 'teasy' ? 'wink' : res.mood === 'curious' ? 'curious' : 'happy',
          });

          if (dismissId !== null) window.clearTimeout(dismissId);
          dismissId = window.setTimeout(() => {
            if (!cancelled) setAutoComment(null);
          }, 7500);

          scheduleNextNudge();
        } catch {
          // Silently back off when offline, cold-starting, or rate-limited
          scheduleNextNudge(35000 + Math.random() * 15000);
        }
      }, delayMs);
    };

    scheduleNextNudge();

    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (dismissId !== null) window.clearTimeout(dismissId);
    };
  }, [
    studyModeHydrated,
    isLoaded,
    studyMode,
    pageVisible,
    showGreeting,
    greetingName,
    effectiveCourseId,
    effectiveCourseTitle,
    pathname,
    activeCourse,
    triggerMascotBurst,
  ]);

  // Cursor-tracking eye movement across viewport
  useEffect(() => {
    if (typeof window === 'undefined') return;

    function handleMouseMove(e: MouseEvent) {
      if (!launcherRef.current) return;
      if (rafRef.current !== null) return;

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (!launcherRef.current) return;
        const rect = launcherRef.current.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) {
          setPupilOffset({ x: 0, y: 0 });
          return;
        }
        const angle = Math.atan2(dy, dx);
        const maxTravel = 3.2;
        const magnitude = Math.min(1, dist / 140) * maxTravel;
        setPupilOffset({
          x: Math.cos(angle) * magnitude,
          y: Math.sin(angle) * magnitude,
        });
      });
    }

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // Dismiss floating greeting bubble once user opens the chat panel
  useEffect(() => {
    if (open && showGreeting) {
      setShowGreeting(false);
    }
  }, [open, showGreeting]);

  // Clear temporary dashboard course picker when entering a course page
  useEffect(() => {
    if (activeCourse) {
      setPickedCourseId('');
      setPickedMaterials([]);
    }
  }, [activeCourse]);

  // Fetch user's course list when opened outside a course while authenticated
  useEffect(() => {
    if (!open || activeCourse || !isAuthenticated) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const list = await api.getCourses(token);
        if (!cancelled) setUserCourses(list);
      } catch {
        // Non-fatal; project guide remains active
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, activeCourse, isAuthenticated, getToken]);

  async function handlePickCourse(nextCourseId: string) {
    setPickedCourseId(nextCourseId);
    if (!nextCourseId) {
      setPickedMaterials([]);
      return;
    }
    setLoadingPickedCourse(true);
    try {
      const token = await getToken();
      if (!token) return;
      const mats = await api.getMaterials(token, nextCourseId);
      setPickedMaterials(mats);
    } catch {
      toast.error('Could not load materials for that course');
      setPickedCourseId('');
      setPickedMaterials([]);
    } finally {
      setLoadingPickedCourse(false);
    }
  }

  useEffect(() => {
    if (helperMessages.length > 0) {
      helperEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [helperMessages.length, helperLoading]);

  async function sendProjectQuestion(textToSend?: string) {
    const trimmed = (textToSend ?? helperInput).trim();
    if (!trimmed || helperLoading) return;
    if (trimmed.length > 600) {
      toast.error('Question cannot exceed 600 characters');
      return;
    }

    const historyPayload = helperMessages.slice(-4).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 1000),
    }));

    const userMsg: HelperMessage = {
      id: `h_u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    setHelperMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setHelperInput('');
    setHelperLoading(true);

    try {
      const res = await api.askProjectAssistant({
        question: trimmed,
        history: historyPayload.length > 0 ? historyPayload : undefined,
      });
      setHelperMessages((prev) => [
        ...prev,
        {
          id: `h_a_${Date.now()}`,
          role: 'assistant',
          content: res.answer,
        },
      ]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Assistant request failed';
      toast.error(message);
    } finally {
      setHelperLoading(false);
    }
  }

  const orbMotionClass = studyMode
    ? ''
    : activeAnim
      ? ANIM_CLASS_MAP[activeAnim]
      : 'animate-mascot-float';

  const visibleSpeechBubble = !open && (showGreeting || (!studyMode && Boolean(autoComment)));

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3 pointer-events-none">
      {/* Dashing Floating Chatbox Panel */}
      {open && (
        <section
          aria-label="AI LMS Project Chatbox"
          className="pointer-events-auto w-[412px] max-w-[calc(100vw-2rem)] max-h-[min(630px,calc(100vh-6.5rem))] rounded-3xl border border-emerald-500/20 dark:border-emerald-400/20 bg-card/95 backdrop-blur-xl shadow-[0_24px_64px_-16px_rgba(16,185,129,0.28)] dark:shadow-[0_24px_70px_-12px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden animate-fade-up"
        >
          {/* Top Metallic Shimmer Hairline */}
          <div className="h-[2px] w-full bg-gradient-to-r from-emerald-400/70 via-amber-300/80 to-teal-400/70 shrink-0" />

          {/* Dashing Layered Header */}
          <div className="relative flex items-center justify-between gap-2 px-4 py-3.5 bg-gradient-to-br from-[#0e3528] via-[#102922] to-[#111822] text-white overflow-hidden">
            {/* Subtle Header Ambient Glow */}
            <div
              className="pointer-events-none absolute -top-10 -right-6 h-28 w-28 rounded-full bg-emerald-400/20 blur-2xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-10 left-8 h-24 w-24 rounded-full bg-amber-300/10 blur-2xl"
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center gap-3 min-w-0">
              <div
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/25 shadow-inner ${orbMotionClass}`}
              >
                <MascotEyes
                  offset={pupilOffset}
                  size="sm"
                  expression={studyMode ? 'normal' : eyeExpression}
                />
                {!studyMode && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#102922]"
                    aria-hidden="true"
                  />
                )}
              </div>

              <div className="min-w-0">
                <p className="text-[13px] font-bold tracking-tight leading-tight truncate text-white">
                  {effectiveCourseId ? effectiveCourseTitle : 'Study Companion'}
                </p>
                <p className="text-[11px] text-emerald-100/80 truncate mt-0.5">
                  {studyMode
                    ? `Study Mode • Focus locked for ${greetingName}`
                    : effectiveCourseId
                      ? `Course notes & Q&A • ${greetingName}`
                      : `Hi ${greetingName} • Coursework guide`}
                </p>
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleStudyMode}
                aria-pressed={studyMode}
                aria-label={studyMode ? 'Disable Study Mode' : 'Enable Study Mode'}
                title={
                  studyMode
                    ? 'Study Mode active (click to resume mascot animations & nudges)'
                    : 'Turn on Study Mode to disable random animations & nudges'
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-all cursor-pointer ${
                  studyMode
                    ? 'bg-amber-400/20 text-amber-200 border-amber-300/45 shadow-[0_0_14px_rgba(251,191,36,0.25)]'
                    : 'bg-white/10 text-white/85 border-white/20 hover:bg-white/20 hover:text-white'
                }`}
              >
                {studyMode ? (
                  <BookOpenCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                )}
                <span>Study Mode</span>
              </button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close chatbox"
                onClick={() => setOpen(false)}
                className="h-8 w-8 rounded-full text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Slim Mode / Whisper & Course Picker Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-border/70 bg-muted/40 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {studyMode ? (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-muted-foreground truncate">
                    Focus lock — random animations &amp; nudges paused
                  </span>
                </>
              ) : autoComment ? (
                <>
                  <Flame className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-foreground/90 font-medium truncate">
                    {autoComment.text}
                  </span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="text-muted-foreground truncate">
                    Playful companion active
                  </span>
                </>
              )}
            </div>

            {!activeCourse && isAuthenticated && userCourses.length > 0 && (
              <select
                value={pickedCourseId}
                onChange={(e) => handlePickCourse(e.target.value)}
                aria-label="Switch assistant course scope"
                className="h-6 max-w-[140px] rounded-full border border-border bg-background/80 px-2.5 text-[11px] font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Workspace Guide</option>
                {userCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Chat Body */}
          <div className="p-3.5 flex-1 overflow-y-auto bg-gradient-to-b from-transparent to-muted/15">
            {loadingPickedCourse ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span>Loading course materials...</span>
              </div>
            ) : effectiveCourseId ? (
              <CourseChat
                courseId={effectiveCourseId}
                materials={effectiveMaterials}
                compact
              />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {helperMessages.length === 0 ? (
                    <div className="relative rounded-2xl border border-border/80 bg-background/70 p-4 space-y-3.5 text-xs shadow-sm overflow-hidden">
                      <div
                        className="pointer-events-none absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500/60 via-teal-400/60 to-amber-400/60"
                        aria-hidden="true"
                      />
                      <div className="flex items-start gap-2.5 pt-0.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <Sparkles className="h-4 w-4" />
                        </div>
                        <div className="space-y-1">
                          <p className="font-semibold text-foreground text-sm leading-snug">
                            Hi {greetingName}!
                          </p>
                          <p className="text-muted-foreground leading-relaxed">
                            Ask me anything about <strong>AI LMS</strong> — courses,
                            step-by-step lessons, uploads, quizzes, or toggling{' '}
                            <strong>Study Mode</strong>. Open any course to search directly inside
                            your notes.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {PROJECT_STARTERS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => sendProjectQuestion(q)}
                            className="group flex items-center justify-between gap-2 text-left rounded-xl border border-border/80 bg-card/80 px-3 py-2 text-[11px] font-medium text-foreground hover:border-primary/50 hover:bg-primary/5 transition-all"
                          >
                            <span>{q}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    helperMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-gradient-to-br from-emerald-700 to-teal-800 dark:from-emerald-500 dark:to-teal-600 text-white dark:text-slate-950 font-medium ml-8 shadow-sm rounded-br-sm'
                            : 'bg-background/90 border border-border/80 text-foreground mr-4 shadow-sm rounded-bl-sm'
                        }`}
                      >
                        {m.role === 'assistant' ? (
                          <Markdown content={m.content} className="text-xs" />
                        ) : (
                          <p className="whitespace-pre-wrap">{m.content}</p>
                        )}
                      </div>
                    ))
                  )}
                  {helperLoading && (
                    <div className="inline-flex items-center gap-1.5 rounded-2xl border border-border/70 bg-background/80 px-3.5 py-2.5 text-xs text-muted-foreground shadow-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-primary animate-typing-dot" />
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-primary animate-typing-dot"
                        style={{ animationDelay: '160ms' }}
                      />
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-primary animate-typing-dot"
                        style={{ animationDelay: '320ms' }}
                      />
                    </div>
                  )}
                  <div ref={helperEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendProjectQuestion();
                  }}
                  className="pt-2 border-t border-border/70"
                >
                  <div className="rounded-2xl border border-border bg-background/90 p-2 shadow-sm focus-within:ring-2 focus-within:ring-primary/30 transition-shadow">
                    <Textarea
                      value={helperInput}
                      onChange={(e) => setHelperInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          sendProjectQuestion();
                        }
                      }}
                      placeholder="Ask about using AI LMS or your courses..."
                      rows={2}
                      maxLength={600}
                      disabled={helperLoading}
                      className="min-h-[46px] resize-none border-0 bg-transparent p-1.5 text-xs shadow-none focus-visible:ring-0"
                    />
                    <div className="flex items-center justify-between gap-2 pt-1.5 px-1">
                      <span className="text-[10px] text-muted-foreground">
                        {helperInput.length}/600 · Enter to ask
                      </span>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={helperLoading || !helperInput.trim()}
                        className="h-7 rounded-xl px-3.5 gap-1.5 text-xs shadow-sm"
                      >
                        {helperLoading ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Send className="h-3 w-3" />
                        )}
                        Ask
                      </Button>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Launcher Row: Speech Bubble (Greeting / Dynamic AI Nudge) + Dashing Mascot Orb */}
      <div className="pointer-events-auto relative flex items-center gap-3">
        {visibleSpeechBubble && (
          <div className="animate-greet-pop relative flex items-stretch max-w-[270px] rounded-2xl border border-emerald-500/30 bg-card/95 backdrop-blur-xl shadow-[0_14px_34px_-10px_rgba(16,185,129,0.28)] dark:shadow-[0_14px_34px_-8px_rgba(0,0,0,0.75)] overflow-hidden">
            {/* Accent Stripe */}
            <div className="w-1 shrink-0 bg-gradient-to-b from-emerald-400 via-teal-500 to-amber-400" />

            {showGreeting ? (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-primary/5 transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5 text-amber-500 dark:text-amber-400 shrink-0 animate-mascot-wave"
                  aria-hidden="true"
                >
                  <path
                    d="M18.5 11.5V6a1.5 1.5 0 0 0-3 0v3.5m0-3.5V4.5a1.5 1.5 0 0 0-3 0v5m0-5V5.5a1.5 1.5 0 0 0-3 0v6m0-4.5a1.5 1.5 0 0 0-3 0v7.2a5.8 5.8 0 0 0 5.8 5.8h.5a5.5 5.5 0 0 0 5.5-5.5v-3a1.5 1.5 0 0 0-3 0Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div>
                  <p className="text-xs font-bold text-foreground leading-none">
                    Hi {greetingName}!
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-tight">
                    Ready to knock out a lesson?
                  </p>
                </div>
              </button>
            ) : autoComment ? (
              <div
                key={autoComment.id}
                role="status"
                aria-live="polite"
                className="flex items-start gap-2 pl-3 pr-2 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setAutoComment(null);
                    setOpen(true);
                  }}
                  className="flex-1 text-left group"
                >
                  <p className="text-[11.5px] font-medium text-foreground leading-snug group-hover:text-primary transition-colors">
                    {autoComment.text}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setAutoComment(null)}
                  aria-label="Dismiss study companion comment"
                  className="p-0.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* Dashing Mascot Orb */}
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={open ? 'Close project assistant chat' : 'Open project assistant chat'}
          aria-expanded={open}
          data-study-mode={studyMode ? 'on' : 'off'}
          data-mascot-anim={activeAnim || 'idle'}
          className={`group relative flex h-[60px] w-[60px] items-center justify-center rounded-full shadow-2xl transition-transform duration-200 hover:scale-105 active:scale-95 ${orbMotionClass}`}
        >
          {/* Outer Rotating Conic Halo Ring */}
          <span
            className={`absolute -inset-[3px] rounded-full pointer-events-none ${
              studyMode
                ? 'bg-gradient-to-br from-amber-400/50 via-slate-400/30 to-emerald-500/40'
                : 'opacity-90 animate-orb-ring'
            }`}
            style={
              studyMode
                ? undefined
                : {
                    background:
                      'conic-gradient(from 0deg, #34d399, #fbbf24, #14b8a6, #10b981, #34d399)',
                  }
            }
            aria-hidden="true"
          />

          {/* Soft Ambient Glow Aura */}
          <span
            className={`absolute -inset-2 rounded-full blur-md pointer-events-none transition-opacity ${
              studyMode
                ? 'bg-amber-400/15 opacity-45'
                : 'bg-emerald-400/30 opacity-65 group-hover:opacity-100'
            }`}
            aria-hidden="true"
          />

          {/* Main Sphere Shell with Glass Specular Reflection */}
          <span className="relative z-10 flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 via-emerald-800 to-slate-950 dark:from-emerald-400 dark:via-teal-600 dark:to-emerald-950 text-white shadow-inner ring-1 ring-white/25 overflow-hidden">
            {/* Top-left glossy highlight */}
            <span
              className="pointer-events-none absolute top-1 left-2 h-4 w-7 -rotate-12 rounded-full bg-white/25 blur-[1px]"
              aria-hidden="true"
            />
            {open ? (
              <X className="relative z-10 h-6 w-6" />
            ) : (
              <span className="relative z-10">
                <MascotEyes
                  offset={pupilOffset}
                  size="md"
                  expression={studyMode ? 'normal' : eyeExpression}
                />
              </span>
            )}
          </span>

          {/* Corner Badge: Study Mode Focus Indicator vs Playful Live Spark */}
          <span
            className={`absolute -top-0.5 -right-0.5 z-20 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-background shadow-md ${
              studyMode
                ? 'bg-amber-400 text-slate-950'
                : 'bg-emerald-400 text-emerald-950'
            }`}
            aria-hidden="true"
          >
            {studyMode ? (
              <BookOpenCheck className="h-3 w-3" />
            ) : (
              <Sparkles className="h-2.5 w-2.5" />
            )}
          </span>
        </button>
      </div>
    </div>
  );
}
