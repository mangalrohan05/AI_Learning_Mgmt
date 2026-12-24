export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { Show, UserButton } from '@clerk/nextjs';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme-toggle';
import { GuestLoginButton } from '@/components/auth/guest-login-button';
import { AtelierBackdrop } from '@/components/layout/atelier-backdrop';
import { HeroStudyDeskArt } from '@/components/ui/study-illustrations';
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
  Target,
} from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground bg-dot-pattern">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border/80 bg-card/80 px-6 backdrop-blur-xl shadow-xs">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary via-emerald-600 to-teal-700 text-primary-foreground shadow-sm ring-1 ring-white/20 transition-transform group-hover:scale-105">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="tracking-tight">AI LMS</span>
          </Link>

          <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-muted-foreground">
            <a href="#preview" className="hover:text-foreground transition-colors">
              Lesson Studio
            </a>
            <a href="#workflow" className="hover:text-foreground transition-colors">
              How it Works
            </a>
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
          </nav>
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

      {/* Hero Section with Editorial Split Artwork, Sketch Motif & Notebook Preview */}
      <section className="relative overflow-hidden atelier-aura pt-12 pb-20 md:pt-20 md:pb-24 px-4">
        <AtelierBackdrop variant="hero" />
        <div className="relative z-10 max-w-6xl mx-auto space-y-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center animate-fade-up">
            {/* Left Editorial Typography & CTAs */}
            <div className="lg:col-span-7 text-center lg:text-left space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card/90 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                <span>Coursework Atelier · Guided Lessons &amp; SSC CBT</span>
              </div>

              <h1 className="text-4xl sm:text-5xl md:text-[3.4rem] font-bold tracking-tight leading-[1.08]">
                Study directly from your{' '}
                <span className="relative inline-block font-serif italic font-semibold bg-gradient-to-r from-primary via-emerald-500 to-amber-500 dark:from-emerald-400 dark:via-teal-300 dark:to-amber-300 bg-clip-text text-transparent">
                  own course files
                  <svg
                    viewBox="0 0 220 14"
                    fill="none"
                    aria-hidden="true"
                    className="absolute -bottom-2 left-0 w-full h-3 text-amber-500/75"
                  >
                    <path
                      d="M3 10 C58 2 145 3 217 9"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="max-w-2xl mx-auto lg:mx-0 text-base sm:text-lg text-muted-foreground leading-relaxed">
                Keep your slides, PDFs, recorded lectures, syllabus plans, and exam prep in one
                crafted studio. Learn step-by-step with exact page citations and timed PYQ mocks.
              </p>

              <div className="flex flex-col sm:flex-row items-center lg:justify-start justify-center gap-3 pt-2">
                <Suspense fallback={<div className="h-11 w-36" />}>
                  <Show when="signed-out">
                    <Button size="lg" className="gap-2 shadow-md w-full sm:w-auto" asChild>
                      <Link href="/sign-up">
                        Get started
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      className="w-full sm:w-auto bg-card/85"
                      asChild
                    >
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

              <div className="pt-2 flex flex-wrap items-center lg:justify-start justify-center gap-5 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CheckCircle className="h-3.5 w-3.5 text-primary" />
                  Step-by-step lessons
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle className="h-3.5 w-3.5 text-primary" />
                  Exact page citations
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle className="h-3.5 w-3.5 text-amber-500" />
                  4,151 verified SSC CGL PYQs
                </span>
              </div>
            </div>

            {/* Right Framed Architectural Desk Drawing */}
            <div className="lg:col-span-5 relative flex items-center justify-center">
              <div className="relative w-full max-w-[400px] rounded-3xl border border-border/90 atelier-card bg-grid-pattern p-5 shadow-xl">
                <div className="pointer-events-none absolute -top-3 -right-3 rounded-full border border-amber-500/35 bg-card px-3 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 shadow-sm">
                  Interactive Notes + CBT
                </div>
                <HeroStudyDeskArt className="mx-auto text-foreground" />
              </div>
            </div>
          </div>

          {/* Interactive-style Bound Notebook Workspace Preview Card */}
          <div
            id="preview"
            className="rounded-2xl border border-border bg-card/95 backdrop-blur-md shadow-xl overflow-hidden animate-fade-up"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-primary via-emerald-400 to-amber-500" />
            <div className="flex items-center justify-between border-b border-border bg-muted/45 px-5 py-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <BookOpen className="h-4 w-4 text-primary" />
                <span>Organic Chemistry I — Lesson View</span>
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

            <div className="p-6 md:p-8 pl-12 md:pl-14 grid grid-cols-1 md:grid-cols-12 gap-6 items-start bg-notebook-paper">
              <div className="md:col-span-8 space-y-4">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Module II • Reaction Mechanisms
                  </p>
                  <h2 className="text-lg md:text-xl font-bold">
                    Nucleophilic Substitution: SN1 vs. SN2 Pathways
                  </h2>
                </div>
                <p className="text-xs md:text-sm text-muted-foreground leading-relaxed bg-card/90 rounded-xl border border-border/80 p-4 shadow-xs">
                  An{' '}
                  <code className="font-mono text-foreground bg-muted px-1 py-0.5 rounded">
                    SN2
                  </code>{' '}
                  reaction proceeds in a single concerted step with backside attack and inversion of
                  stereochemistry, whereas{' '}
                  <code className="font-mono text-foreground bg-muted px-1 py-0.5 rounded">
                    SN1
                  </code>{' '}
                  forms a planar carbocation intermediate first.
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">
                    <FileText className="h-3 w-3 text-primary" />
                    Chapter_06_Reactions.pdf (p. 14)
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-700 dark:text-amber-300">
                    2 quick review questions ready
                  </span>
                </div>
              </div>

              <div className="md:col-span-4 rounded-xl border border-border atelier-card p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Course Progress</span>
                  <span className="font-mono text-primary">40%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                  <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-primary to-emerald-400" />
                </div>
                <div className="space-y-1.5 pt-1 text-[11px]">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <CheckCircle className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">1. Bonding &amp; Hybridization</span>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-foreground rounded-md bg-primary/10 px-2 py-1 border border-primary/25">
                    <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">2. SN1 vs. SN2 Mechanisms</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground/75 px-2">
                    <span className="h-2 w-2 rounded-full border border-muted-foreground shrink-0" />
                    <span className="truncate">3. Elimination (E1 &amp; E2)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Strip with Dotted Connector Track */}
      <section
        id="workflow"
        className="border-t border-border/70 bg-card/70 backdrop-blur-sm py-14 px-4"
      >
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="text-center space-y-1.5">
            <Badge variant="outline" className="text-[10px] uppercase tracking-wider">
              3-Step Study Flow
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              From raw notes to exam confidence
            </h2>
          </div>

          <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                title: 'Add your syllabus or notes',
                desc: 'Start with a topic, paste a course syllabus, type your own notes, or upload PDFs, handouts, and lecture recordings.',
                accent: 'from-primary to-emerald-400',
              },
              {
                step: '02',
                title: 'Learn at your own pace',
                desc: 'Read clear lessons one part at a time, open cited pages in the built-in reader, and ask questions whenever stuck.',
                accent: 'from-amber-500 to-orange-400',
              },
              {
                step: '03',
                title: 'Review and stay on track',
                desc: 'Turn notes into short practice quizzes, check off weekly study goals, and master real timed competitive exams.',
                accent: 'from-teal-500 to-primary',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="relative overflow-hidden rounded-2xl border border-border atelier-card p-5 space-y-2.5 hover:border-primary/40 hover:-translate-y-0.5 transition-all"
              >
                <div className={`h-1 w-14 rounded-full bg-gradient-to-r ${item.accent}`} />
                <span className="inline-block font-mono text-[11px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                  STEP {item.step}
                </span>
                <h3 className="text-sm font-bold text-foreground">{item.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Showcase Grid */}
      <section
        id="features"
        className="relative overflow-hidden py-16 px-4 w-full border-t border-border/60 bg-grid-pattern"
      >
        <div className="relative z-10 max-w-6xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-bold tracking-tight">Everything for your coursework</h2>
            <p className="text-muted-foreground max-w-xl mx-auto text-sm">
              Keep up with your classes and exam practice inside a structured, visual workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: BrainCircuit,
                title: 'Guided Step-by-Step Lessons',
                desc: 'Break a syllabus or set of notes into manageable sections with worked examples and quick review checks.',
                tone: 'primary',
              },
              {
                icon: MessageSquare,
                title: 'Course Chat & Cited Reader',
                desc: 'Search across all your notes for answers and jump straight to the exact source passage inside the reader.',
                tone: 'amber',
              },
              {
                icon: Target,
                title: 'SSC CGL CBT & Question Bank',
                desc: 'Simulate real Tier 1 & Tier 2 exams inside a TCS iON workspace backed by 4,151 segregated PYQs.',
                tone: 'primary',
              },
              {
                icon: CalendarCheck,
                title: 'Study Flowchart & Planner',
                desc: 'Turn weekly study hours, exam dates, and weak quiz areas into a live animated flowchart with spaced revision.',
                tone: 'amber',
              },
              {
                icon: Headphones,
                title: 'Recordings & Scanned Notes',
                desc: 'Upload lecture audio under 25 MB for searchable transcripts, or upload scanned slides and handouts.',
                tone: 'primary',
              },
              {
                icon: Award,
                title: 'Assignment Feedback & Quizzes',
                desc: 'Generate 1–25 topic quizzes or submit written drafts for structured scoring out of 10 with clear revision tips.',
                tone: 'amber',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              const isAmber = feat.tone === 'amber';
              return (
                <Card
                  key={feat.title}
                  className="relative overflow-hidden border-border atelier-card hover:border-primary/45 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div
                    className={`h-1 w-full ${
                      isAmber
                        ? 'bg-gradient-to-r from-amber-500/75 to-orange-400/50'
                        : 'bg-gradient-to-r from-primary/80 to-emerald-400/60'
                    }`}
                  />
                  <Icon
                    aria-hidden="true"
                    className={`pointer-events-none absolute -bottom-3 -right-3 h-20 w-20 ${
                      isAmber
                        ? 'text-amber-500/8 dark:text-amber-400/6'
                        : 'text-primary/8 dark:text-primary/6'
                    }`}
                  />
                  <CardHeader className="relative pb-6">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl mb-2 ${
                        isAmber
                          ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20'
                          : 'bg-primary/12 text-primary ring-1 ring-primary/20'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-base">{feat.title}</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      {feat.desc}
                    </CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-card/75 backdrop-blur-sm py-8 px-6 text-center text-xs text-muted-foreground">
        <p>AI LMS — Coursework, Step-by-Step Study &amp; Exam Workspace</p>
      </footer>
    </div>
  );
}
