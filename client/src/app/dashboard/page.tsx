'use client';

import { useEffect, useState } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DashboardScholarArt, EmptyAtelierArt } from '@/components/ui/study-illustrations';
import {
  BookOpen,
  GraduationCap,
  FileText,
  HelpCircle,
  Award,
  BarChart3,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

interface ProgressData {
  counts: {
    courses: number;
    materialsUploaded: number;
    quizzesAttempted: number;
    assignmentsEvaluated: number;
  };
  averageQuizScore: number;
  recentScores: {
    id: string;
    name: string;
    quizTitle: string;
    courseTitle: string;
    score: number;
    date: string;
  }[];
  recentCourses?: {
    id: string;
    title: string;
    description: string | null;
    isOwner: boolean;
    materialsCount: number;
    quizzesCount: number;
  }[];
  courseProgress: {
    courseId: string;
    courseTitle: string;
    totalQuizzes: number;
    completedQuizzes: number;
    materialsCount?: number;
    assignmentsCount?: number;
    completionPercentage: number;
  }[];
}

export default function DashboardOverviewPage() {
  const { getToken, user } = useAppAuth();
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadProgress() {
      try {
        const token = await getToken();
        if (token) {
          const res = await api.getUserProgress(token);
          setProgress(res);
        }
      } catch (err) {
        console.error('Failed to load dashboard progress:', err);
      } finally {
        setLoading(false);
      }
    }
    loadProgress();
  }, [getToken]);

  return (
    <div className="space-y-8 max-w-6xl mx-auto animate-fade-up">
      {/* Welcome Banner with Notebook Texture & Custom Scholar Illustration */}
      <div className="relative overflow-hidden rounded-2xl border border-border atelier-card bg-notebook-paper p-6 pl-12 md:p-8 md:pl-14 shadow-sm">
        <div className="pointer-events-none absolute -top-12 right-16 h-40 w-40 rounded-full bg-emerald-400/15 blur-2xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <Badge
              variant="outline"
              className="text-[10px] font-semibold uppercase tracking-wider bg-card/85 border-primary/25 text-primary"
            >
              Study Overview
            </Badge>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
              Welcome back,{' '}
              <span className="font-serif italic text-primary">{user?.firstName || 'Scholar'}</span>
            </h1>
            <p className="text-sm md:text-base text-muted-foreground">
              Your coursework, quiz mastery, PYQ readiness, and study schedule in one place.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Button asChild size="sm">
                <Link href="/dashboard/courses">My Courses</Link>
              </Button>
              <Button variant="outline" size="sm" className="bg-card/85" asChild>
                <Link href="/dashboard/explore">Browse Courses</Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/dashboard/ssc-cgl">SSC CGL Prep</Link>
              </Button>
            </div>
          </div>

          <DashboardScholarArt className="hidden sm:block shrink-0" />
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="relative overflow-hidden atelier-card hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
          <div className="h-0.5 w-full bg-gradient-to-r from-primary to-emerald-400" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Courses</CardTitle>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <GraduationCap className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-12" />
            ) : (
              <div className="text-2xl font-bold tabular-nums">{progress?.counts.courses ?? 0}</div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Owned &amp; enrolled</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden atelier-card hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
          <div className="h-0.5 w-full bg-gradient-to-r from-amber-500 to-orange-400" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Materials</CardTitle>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <FileText className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-12" />
            ) : (
              <div className="text-2xl font-bold tabular-nums">
                {progress?.counts.materialsUploaded ?? 0}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Files &amp; recordings</p>
          </CardContent>
        </Card>

        <Card className="bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Quizzes Taken</CardTitle>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <HelpCircle className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-12" />
            ) : (
              <div className="text-2xl font-bold tabular-nums">
                {progress?.counts.quizzesAttempted ?? 0}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Completed attempts</p>
          </CardContent>
        </Card>

        <Card className="bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Assignments</CardTitle>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-12" />
            ) : (
              <div className="text-2xl font-bold tabular-nums">
                {progress?.counts.assignmentsEvaluated ?? 0}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Graded submissions</p>
          </CardContent>
        </Card>

        <Card className="col-span-2 lg:col-span-1 bg-card/95 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Average Score</CardTitle>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Award className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold tabular-nums">
                {progress?.averageQuizScore ?? 0}%
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Across quizzes</p>
          </CardContent>
        </Card>
      </div>

      {/* Analytics: Bar Chart & Per-Course Completion */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Recharts Bar Chart of Recent Quiz Scores */}
        <Card className="lg:col-span-7 border-border atelier-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Recent Quiz Scores
                </CardTitle>
                <CardDescription className="text-xs">
                  Your last 10 quiz attempts
                </CardDescription>
              </div>
            </div>

            {loading ? (
              <div className="h-64 flex items-center justify-center">
                <Skeleton className="h-full w-full rounded-xl" />
              </div>
            ) : progress?.recentScores && progress.recentScores.length > 0 ? (
              <div className="h-64 w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={progress.recentScores} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis
                      dataKey="name"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="rounded-xl border border-border bg-card p-3 shadow-lg text-xs">
                              <p className="font-bold text-foreground">{data.quizTitle}</p>
                              <p className="text-[11px] text-muted-foreground">{data.courseTitle}</p>
                              <p className="text-primary font-black mt-1">Score: {data.score}%</p>
                              <p className="text-[10px] text-muted-foreground">{data.date}</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="score"
                      fill="hsl(var(--primary))"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center border border-dashed border-border rounded-xl bg-grid-pattern text-center p-6 space-y-2.5">
                <EmptyAtelierArt />
                <div>
                  <p className="text-sm font-semibold">No quiz attempts yet</p>
                  <p className="text-xs text-muted-foreground max-w-xs mt-1">
                    Open a course workspace and generate a practice quiz to track score trends.
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/dashboard/courses">Open Courses</Link>
                </Button>
              </div>
            )}
          </div>
        </Card>

        {/* Right: Per-Course Progress Bars */}
        <Card className="lg:col-span-5 border-border atelier-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Course Progress
                </CardTitle>
                <CardDescription className="text-xs">
                  Quizzes tried in each course
                </CardDescription>
              </div>
            </div>

            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : progress?.courseProgress && progress.courseProgress.length > 0 ? (
              <div className="space-y-4">
                {progress.courseProgress.map((item) => (
                  <div
                    key={item.courseId}
                    className="p-3 rounded-xl border border-border/80 bg-background/50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/dashboard/courses/${item.courseId}`}
                        className="text-xs font-semibold hover:text-primary transition-colors truncate"
                      >
                        {item.courseTitle}
                      </Link>
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                        {item.completedQuizzes} / {item.totalQuizzes} ({item.completionPercentage}%)
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full bg-primary transition-all duration-300 rounded-full"
                        style={{ width: `${item.completionPercentage}%` }}
                      />
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground pt-0.5">
                      <span>{item.materialsCount ?? 0} materials</span>
                      <span>•</span>
                      <span>{item.assignmentsCount ?? 0} assignments</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center border border-dashed border-border rounded-xl bg-grid-pattern text-center p-6 space-y-2.5">
                <EmptyAtelierArt />
                <div>
                  <p className="text-sm font-semibold">No courses yet</p>
                  <p className="text-xs text-muted-foreground max-w-xs mt-1">
                    Create a course or join public courses from Explore to track progress.
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/dashboard/explore">Explore Courses</Link>
                </Button>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Quick Access: Your Courses */}
      {!loading && progress?.recentCourses && progress.recentCourses.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Your Courses</h2>
            <Link
              href="/dashboard/courses"
              className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {progress.recentCourses.slice(0, 6).map((course) => (
              <Link
                key={course.id}
                href={`/dashboard/courses/${course.id}`}
                className="group rounded-xl border border-border bg-card/60 p-4 hover:border-primary/50 hover:bg-card/90 transition-all flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={course.isOwner ? 'default' : 'secondary'} className="text-[10px]">
                      {course.isOwner ? 'Owner' : 'Enrolled'}
                    </Badge>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <h3 className="text-sm font-semibold line-clamp-1 group-hover:text-primary transition-colors">
                    {course.title}
                  </h3>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {course.description || 'Open course workspace'}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground border-t border-border/50 pt-2">
                  <span>{course.materialsCount} materials</span>
                  <span>•</span>
                  <span>{course.quizzesCount} quizzes</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
