'use client';

import React, { useEffect, useRef, useState } from 'react';
import { api, Course, Material } from '@/lib/api';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { useActiveCourse } from '@/components/chat/active-course-context';
import { CourseChat } from '@/components/chat/CourseChat';
import { Markdown } from '@/components/ui/markdown';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Send, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';

const GREET_STORAGE_KEY = 'ai_lms_mascot_greeted';

const PROJECT_STARTERS = [
  'How does step-by-step Learn mode work?',
  'What file & audio formats can I upload?',
  'How do Guest Mode and invite codes work?',
];

interface HelperMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

function MascotEyes({
  offset,
  size = 'md',
}: {
  offset: { x: number; y: number };
  size?: 'sm' | 'md';
}) {
  const eyeClass = size === 'sm' ? 'h-3 w-2.5' : 'h-4 w-3.5';
  const pupilClass = size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2';
  const glintClass = size === 'sm' ? 'h-0.5 w-0.5' : 'h-1 w-1';

  return (
    <div className="flex items-center justify-center gap-1.5 select-none" aria-hidden="true">
      {[0, 1].map((idx) => (
        <div
          key={idx}
          className={`${eyeClass} relative rounded-full bg-[#faf8f3] shadow-inner flex items-center justify-center overflow-hidden animate-eye-blink ring-1 ring-emerald-950/20`}
        >
          {/* Soft bubbling highlight ring inside sclera */}
          <span className="absolute inset-0 rounded-full bg-emerald-200/20 animate-eye-bubble pointer-events-none" />
          {/* Cursor-following pupil */}
          <span
            className={`${pupilClass} relative rounded-full bg-[#0b1411] transition-transform duration-75 ease-out flex items-start justify-end p-[1px]`}
            style={{
              transform: `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0)`,
            }}
          >
            <span className={`${glintClass} rounded-full bg-white block`} />
          </span>
        </div>
      ))}
    </div>
  );
}

export function FloatingChatWidget() {
  const { getToken, isAuthenticated } = useAppAuth();
  const { activeCourse } = useActiveCourse();

  const [open, setOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(false);
  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 });
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const rafRef = useRef<number | null>(null);

  // Project-scoped helper chat state (used outside courses or when Project Helper is selected)
  const [helperMessages, setHelperMessages] = useState<HelperMessage[]>([]);
  const [helperInput, setHelperInput] = useState('');
  const [helperLoading, setHelperLoading] = useState(false);
  const helperEndRef = useRef<HTMLDivElement | null>(null);

  // Optional course picker when opening the widget outside a course page
  const [userCourses, setUserCourses] = useState<Course[]>([]);
  const [pickedCourseId, setPickedCourseId] = useState<string>('');
  const [pickedMaterials, setPickedMaterials] = useState<Material[]>([]);
  const [loadingPickedCourse, setLoadingPickedCourse] = useState(false);

  // First-visit welcome wave ("HI!") stored in localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const alreadyGreeted = window.localStorage.getItem(GREET_STORAGE_KEY);
      if (!alreadyGreeted) {
        window.localStorage.setItem(GREET_STORAGE_KEY, '1');
        const showTimer = window.setTimeout(() => setShowGreeting(true), 350);
        const hideTimer = window.setTimeout(() => setShowGreeting(false), 5800);
        return () => {
          window.clearTimeout(showTimer);
          window.clearTimeout(hideTimer);
        };
      }
    } catch {
      // Ignore storage access failures cleanly
    }
  }, []);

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

  // Auto-dismiss welcome bubble when user opens chat
  useEffect(() => {
    if (open && showGreeting) {
      setShowGreeting(false);
    }
  }, [open, showGreeting]);

  // Clear temporary dashboard course picker when entering an actual course page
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
        // Non-fatal; project helper remains active
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, activeCourse, isAuthenticated, getToken]);

  // Load materials if user switches scope to one of their courses from the widget header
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

  const effectiveCourseId = activeCourse?.courseId || (pickedCourseId || null);
  const effectiveMaterials = activeCourse
    ? activeCourse.materials
    : pickedCourseId
      ? pickedMaterials
      : [];
  const effectiveCourseTitle = activeCourse
    ? activeCourse.courseTitle
    : userCourses.find((c) => c.id === pickedCourseId)?.title || 'Course';

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3 pointer-events-none">
      {/* Floating Chat Panel */}
      {open && (
        <section
          aria-label="AI LMS Project Chatbox"
          className="pointer-events-auto w-[395px] max-w-[calc(100vw-2rem)] max-h-[min(600px,calc(100vh-6.5rem))] rounded-2xl border border-border bg-card/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden animate-fade-up"
        >
          {/* Chat Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border bg-primary text-primary-foreground">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/20 ring-1 ring-white/20">
                <MascotEyes offset={pupilOffset} size="sm" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-tight truncate">
                  {effectiveCourseId ? effectiveCourseTitle : 'AI LMS Assistant'}
                </p>
                <p className="text-[10px] opacity-85 truncate">
                  {effectiveCourseId
                    ? 'Scoped to course materials & tutor'
                    : 'Scoped strictly to AI LMS workspace'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!activeCourse && isAuthenticated && userCourses.length > 0 && (
                <select
                  value={pickedCourseId}
                  onChange={(e) => handlePickCourse(e.target.value)}
                  aria-label="Switch assistant course scope"
                  className="h-7 max-w-[130px] rounded-md border border-white/25 bg-black/20 px-1.5 text-[11px] text-primary-foreground focus:outline-none"
                >
                  <option value="" className="bg-card text-foreground">
                    Project Helper
                  </option>
                  {userCourses.map((c) => (
                    <option key={c.id} value={c.id} className="bg-card text-foreground">
                      {c.title}
                    </option>
                  ))}
                </select>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close chatbox"
                onClick={() => setOpen(false)}
                className="h-7 w-7 text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Chat Body */}
          <div className="p-3 flex-1 overflow-y-auto">
            {loadingPickedCourse ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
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
                <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
                  {helperMessages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3.5 space-y-3 text-xs">
                      <div className="flex items-start gap-2">
                        <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <p className="text-foreground/90 leading-relaxed">
                          Hi! I help with <strong>AI LMS</strong> workflows, Learn mode, uploads,
                          quizzes, and navigation. Open any course to query its study materials
                          directly.
                        </p>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {PROJECT_STARTERS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => sendProjectQuestion(q)}
                            className="text-left rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-[11px] text-foreground hover:border-primary/50 hover:bg-primary/5 transition-colors"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    helperMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-primary text-primary-foreground ml-6'
                            : 'bg-muted/60 border border-border text-foreground mr-4'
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
                    <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      <span>Thinking...</span>
                    </div>
                  )}
                  <div ref={helperEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendProjectQuestion();
                  }}
                  className="space-y-1.5 pt-2 border-t border-border"
                >
                  <div className="relative">
                    <Textarea
                      value={helperInput}
                      onChange={(e) => setHelperInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          sendProjectQuestion();
                        }
                      }}
                      placeholder="Ask about AI LMS features or your workspace..."
                      rows={2}
                      maxLength={600}
                      disabled={helperLoading}
                      className="resize-none pr-12 text-xs"
                    />
                    <span className="absolute right-2.5 bottom-2 text-[10px] text-muted-foreground">
                      {helperInput.length}/600
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-muted-foreground">
                      Scoped strictly to AI LMS project
                    </span>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={helperLoading || !helperInput.trim()}
                      className="h-7 px-3 gap-1 text-xs"
                    >
                      {helperLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                      Ask
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Launcher Row: 1st-Visit Waving HI Bubble + Bubbling Cursor-Tracking Orb */}
      <div className="pointer-events-auto relative flex items-center gap-2.5">
        {showGreeting && !open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="animate-greet-pop group flex items-center gap-2 rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-md px-3.5 py-2 shadow-lg hover:border-primary/60 transition-colors text-left"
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
              <p className="text-xs font-bold text-foreground leading-none">Hi!</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-none">
                AI LMS Helper
              </p>
            </div>
          </button>
        )}

        <button
          ref={launcherRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={open ? 'Close project assistant chat' : 'Open project assistant chat'}
          aria-expanded={open}
          className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-primary via-emerald-700 to-emerald-900 dark:from-emerald-400 dark:via-emerald-500 dark:to-emerald-700 text-primary-foreground shadow-xl ring-2 ring-primary/30 hover:ring-primary/60 hover:scale-105 active:scale-95 transition-all duration-200"
        >
          {/* Ambient glow bubble */}
          <span className="absolute -inset-1 rounded-full bg-primary/20 blur-sm opacity-60 group-hover:opacity-95 animate-eye-bubble pointer-events-none" />
          <span className="relative z-10 flex items-center justify-center">
            {open ? <X className="h-6 w-6" /> : <MascotEyes offset={pupilOffset} size="md" />}
          </span>
        </button>
      </div>
    </div>
  );
}
