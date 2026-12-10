export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { Show, UserButton } from '@clerk/nextjs';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme-toggle';
import { GuestLoginButton } from '@/components/auth/guest-login-button';
import {
  GraduationCap,
  MessageSquare,
  FileText,
  BrainCircuit,
  CalendarCheck,
  CheckCircle,
  ArrowRight,
  Headphones,
  Award,
  BookOpen,
  Sparkles,
} from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground bg-dot-pattern">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border bg-card/80 px-6 backdrop-blur-md">
        <div className="flex items-center gap-2.5 font-bold text-lg">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span>AI LMS</span>
        </div>

        <nav className="flex items-center gap-2.5">
          <ThemeToggle />
          <Suspense fallback={<div className="h-8 w-24" />}>
            <Show when="signed-out">
              <GuestLoginButton
                variant="ghost"
                size="sm"
                label="Guest"
                resumeLabel="Guest Workspace"
              />
              <Button variant="ghost" size="sm" asChild>
                <Link href="/sign-in">Sign in</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/sign-up">Sign up</Link>
              </Button>
            </Show>
            <Show when="signed-in">
              <Button variant="outline" size="sm" asChild>
                <Link href="/dashboard">Open Dashboard</Link>
              </Button>
              <UserButton />
            </Show>
          </Suspense>
        </nav>
      </header>

      {/* Hero Section with Atmospheric Sheen & Live Classroom Preview */}
      <section className="relative overflow-hidden atelier-aura pt-16 pb-20 md:pt-24 md:pb-24 px-4">
        <div className="relative max-w-5xl mx-auto space-y-12">
          <div className="max-w-3xl mx-auto text-center space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-3.5 py-1 text-xs font-medium text-muted-foreground shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span>Course &amp; Step-by-Step Study Workspace</span>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.1]">
              Study directly from your{' '}
              <span className="font-serif italic font-semibold bg-gradient-to-r from-primary via-emerald-500 to-amber-500 dark:from-emerald-400 dark:via-teal-300 dark:to-amber-300 bg-clip-text text-transparent">
                own course files
              </span>
            </h1>

            <p className="max-w-2xl mx-auto text-base sm:text-lg text-muted-foreground leading-relaxed">
              Organize PDFs, lecture audio, handwritten scans, and syllabus topics in one studio.
              Follow guided part-by-part teaching, search notes with citations, and master exams.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Suspense fallback={<div className="h-11 w-36" />}>
                <Show when="signed-out">
                  <Button size="lg" className="gap-2 shadow-md w-full sm:w-auto" asChild>
                    <Link href="/sign-up">
                      Get started
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" className="w-full sm:w-auto bg-card/80" asChild>
                    <Link href="/sign-in">Sign in</Link>
                  </Button>
                  <GuestLoginButton
                    variant="secondary"
                    size="lg"
                    className="gap-2 w-full sm:w-auto"
                  />
                </Show>
                <Show when="signed-in">
                  <Button size="lg" className="gap-2 shadow-md w-full sm:w-auto" asChild>
                    <Link href="/dashboard">
                      Go to dashboard
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </Show>
              </Suspense>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-6 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckCircle className="h-3.5 w-3.5 text-primary" />
                Step-by-step teaching tracks
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle className="h-3.5 w-3.5 text-primary" />
                Source-cited Hybrid RAG &amp; OCR
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle className="h-3.5 w-3.5 text-primary" />
                Audio transcripts, quizzes &amp; plans
              </span>
            </div>
          </div>

          {/* Interactive-style Workspace Preview Card */}
          <div className="rounded-2xl border border-border bg-card/95 backdrop-blur-md shadow-xl overflow-hidden animate-fade-up">
            <div className="h-1 w-full bg-gradient-to-r from-primary via-emerald-400 to-amber-500" />
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <BookOpen className="h-4 w-4 text-primary" />
                <span>Distributed Systems — Guided Classroom</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[10px]">
                  Part 2 of 5
                </Badge>
                <span className="hidden sm:inline text-[11px] font-mono text-muted-foreground">
                  ~12 min
                </span>
              </div>
            </div>

            <div className="p-5 md:p-7 grid grid-cols-1 md:grid-cols-12 gap-6 items-start bg-grid-pattern">
              <div className="md:col-span-8 space-y-4">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Module II • Consensus Protocols
                  </p>
                  <h2 className="text-lg md:text-xl font-bold">
                    Leader Election &amp; Split-Vote Safety in Raft
                  </h2>
                </div>
                <p className="text-xs md:text-sm text-muted-foreground leading-relaxed bg-card/90 rounded-xl border border-border/80 p-4">
                  Each candidate increments its current term, votes for itself, and broadcasts{' '}
                  <code className="font-mono text-foreground bg-muted px-1 py-0.5 rounded">
                    RequestVote
                  </code>{' '}
                  RPCs. Randomized election timeouts between 150–300 ms ensure split votes resolve
                  rapidly within a single majority quorum.
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">
                    <FileText className="h-3 w-3 text-primary" />
                    Lecture_04_Raft.pdf (p. 14)
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-700 dark:text-amber-300">
                    Quick Check Ready • 2 questions
                  </span>
                </div>
              </div>

              <div className="md:col-span-4 rounded-xl border border-border bg-card/95 p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Track Progress</span>
                  <span className="font-mono text-primary">40%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                  <div className="h-full w-2/5 rounded-full bg-primary" />
                </div>
                <div className="space-y-1.5 pt-1 text-[11px]">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <CheckCircle className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">1. Replicated State Machines</span>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-foreground rounded-md bg-primary/10 px-2 py-1 border border-primary/25">
                    <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">2. Leader Election &amp; Terms</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground/75 px-2">
                    <span className="h-2 w-2 rounded-full border border-muted-foreground shrink-0" />
                    <span className="truncate">3. Log Replication &amp; Commit</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Strip */}
      <section className="border-t border-border/70 bg-card/60 backdrop-blur-sm py-12 px-4">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              title: 'Bring Syllabus or Notes',
              desc: 'Paste a topic or syllabus, write Markdown notes, or upload PDFs, scanned handouts, DOCX, and audio lectures.',
            },
            {
              step: '02',
              title: 'Learn Step-by-Step',
              desc: 'Stream focused lesson parts, verify answers inside the Material Reader modal, and resolve doubts cleanly.',
            },
            {
              step: '03',
              title: 'Practice & Track Progress',
              desc: 'Run background-queued quizzes, check off weekly study tasks, and grade drafts against course context.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-border bg-card p-5 space-y-2 shadow-sm"
            >
              <span className="inline-block font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                STEP {item.step}
              </span>
              <h3 className="text-sm font-bold text-foreground">{item.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Showcase Grid */}
      <section className="py-16 px-4 max-w-6xl mx-auto space-y-10 border-t border-border/60 w-full">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-bold tracking-tight">Everything for your coursework</h2>
          <p className="text-muted-foreground max-w-xl mx-auto text-sm">
            Built for instructors organizing structured courses and students mastering dense subjects.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="overflow-hidden border-border bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
            <div className="h-0.5 w-full bg-primary/60" />
            <CardHeader className="pb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary mb-2">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Step-by-Step Classroom</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Break any syllabus, topic, or note stack into editable lessons streamed with examples and micro-checks.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="overflow-hidden border-border bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
            <div className="h-0.5 w-full bg-amber-500/60" />
            <CardHeader className="pb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 mb-2">
                <MessageSquare className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Cited Course Chat &amp; Reader</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Hybrid vector + keyword search finds exact passages and jumps directly to that chunk inside Material Reader.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="overflow-hidden border-border bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
            <div className="h-0.5 w-full bg-primary/60" />
            <CardHeader className="pb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary mb-2">
                <FileText className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Practice Quizzes</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Generate 1–25 customizable MCQs durably in the background and review graded explanations anytime.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="overflow-hidden border-border bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
            <div className="h-0.5 w-full bg-amber-500/60" />
            <CardHeader className="pb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 mb-2">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Interactive Study Plan</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Turn weekly hours, target exam dates, and weak quiz topics into an interactive checklist schedule.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="overflow-hidden border-border bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
            <div className="h-0.5 w-full bg-primary/60" />
            <CardHeader className="pb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary mb-2">
                <Headphones className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Lecture Audio &amp; Scanned OCR</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Transcribe recordings under 25 MB via Whisper and extract scanned handouts automatically with Vision OCR.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="overflow-hidden border-border bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
            <div className="h-0.5 w-full bg-amber-500/60" />
            <CardHeader className="pb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 mb-2">
                <Award className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">RAG Assignment Grading</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Submit drafts or files for rubric feedback grounded against retrieved passages from your course.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-card/70 py-8 px-6 text-center text-xs text-muted-foreground">
        <p>AI LMS — Coursework &amp; Study Workspace</p>
      </footer>
    </div>
  );
}
