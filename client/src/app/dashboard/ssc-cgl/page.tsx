'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, SscDashboardResponse, SscEnglishFocus, SscSection, SscTestMode, SscTier } from '@/lib/api';
import { SscAssessmentActions } from '@/components/ssc-cgl/SscAssessmentActions';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { SscExamEmblemArt } from '@/components/ui/study-illustrations';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Database,
  FileCheck2,
  Keyboard,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';

const SECTION_DRILL_OPTIONS: {
  section: SscSection;
  label: string;
  count: number;
  minutes: number;
}[] = [
  { section: 'REASONING', label: 'Reasoning & GI', count: 25, minutes: 18 },
  { section: 'GENERAL_AWARENESS', label: 'General Awareness', count: 25, minutes: 18 },
  { section: 'QUANT', label: 'Quantitative Aptitude', count: 25, minutes: 18 },
  { section: 'ENGLISH', label: 'English Comprehension', count: 25, minutes: 18 },
];

export default function SscCglPrepPage() {
  const router = useRouter();
  const { getToken } = useAppAuth();
  const [data, setData] = useState<SscDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingCutoff, setRefreshingCutoff] = useState(false);
  const [unseenFirst, setUnseenFirst] = useState(true);
  const [activeTierTab, setActiveTierTab] = useState<'TIER_1' | 'TIER_2'>('TIER_1');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await api.getSscDashboard(token);
      setData(res);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load SSC CGL dashboard');
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleRefreshCutoffs() {
    setRefreshingCutoff(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await api.refreshSscCutoffs(token);
      toast.success(res.statusMessage);
      await loadDashboard();
    } catch (err: any) {
      toast.error(err?.message || 'Could not refresh cutoffs');
    } finally {
      setRefreshingCutoff(false);
    }
  }

  function launchExam(
    tier: SscTier,
    mode: SscTestMode,
    targetSection?: SscSection,
    englishFocus?: SscEnglishFocus
  ) {
    const params = new URLSearchParams({
      tier,
      mode,
      unseenFirst: unseenFirst ? '1' : '0',
    });
    if (targetSection) params.set('section', targetSection);
    if (englishFocus) params.set('englishFocus', englishFocus);
    router.push(`/dashboard/ssc-cgl/exam/launch?${params.toString()}`);
  }

  if (loading && !data) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  const summary = data?.summary;
  const cutoffs = data?.cutoffs;
  const pool = data?.poolStats;
  const tier1CutoffVal = cutoffs?.tier1Latest?.cutoffMarks ?? 136.4;
  const tier2CutoffVal = cutoffs?.tier2Latest?.cutoffMarks ?? 319.0;

  return (
    <div className="space-y-7 max-w-6xl mx-auto pb-12 animate-fade-up">
      {/* Header Banner with Notebook Texture & SSC Exam Crest Illustration */}
      <div className="relative overflow-hidden rounded-2xl border border-border atelier-card bg-notebook-paper p-6 pl-12 sm:p-7 sm:pl-14 shadow-sm">
        <div className="pointer-events-none absolute -top-12 right-12 h-40 w-40 rounded-full bg-emerald-400/15 blur-2xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 text-primary border border-primary/25 px-3 py-1 text-[11px] font-semibold">
              <Target className="h-3.5 w-3.5" />
              <span>SSC CGL CBT Simulator (Tier 1 &amp; Tier 2)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              SSC CGL Prep Workspace
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Randomized PYQ-bank mock tests inside an authentic TCS iON exam interface with unstoppable timing, 2-warning proctoring, SSC positive/negative auto-marking, and General (UR) cutoff analytics.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 shrink-0">
            <SscExamEmblemArt className="hidden xl:block" />
            {pool && (
              <div className="rounded-xl border border-border/90 atelier-card px-4 py-3 text-xs space-y-1 shrink-0 w-full sm:w-auto">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Database className="h-3.5 w-3.5 text-primary" />
                  <span>Indexed Question Pool: {pool.totalQuestions} Qs</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  R:{pool.bySection.REASONING} · Q:{pool.bySection.QUANT} · E:{pool.bySection.ENGLISH} · GA:{pool.bySection.GENERAL_AWARENESS} · Comp:{pool.bySection.COMPUTER}
                </p>
                {pool.englishBreakdown && (
                  <p className="text-[10.5px] text-muted-foreground">
                    English split: {pool.englishBreakdown.standalone} standalone +{' '}
                    {pool.englishBreakdown.passageQuestions} passage Qs ({pool.englishBreakdown.passageSets} linked sets)
                  </p>
                )}
                <div className="pt-1.5">
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="w-full justify-between h-8 text-xs gap-2"
                  >
                    <Link href="/dashboard/ssc-cgl/question-bank">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        Open Question Bank ({pool.totalQuestions})
                      </span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </Button>
                </div>
                {pool.isStarterBank && (
                  <p className="text-[10.5px] text-amber-600 dark:text-amber-400">
                    Running on starter PYQ set — ingest local PYQs anytime via `npm run ingest:ssc`
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Unfinished Exam Resume Banner */}
      {data?.activeAttempt && (
        <Card className="border-amber-500/45 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-amber-600 shrink-0 animate-pulse" />
            <div>
              <p className="text-sm font-bold text-foreground">
                In-Progress Test Running: {data.activeAttempt.title}
              </p>
              <p className="text-xs text-muted-foreground">
                Server clock is still counting down ({Math.ceil(data.activeAttempt.serverRemainingMs / 60000)} min left).
              </p>
            </div>
          </div>
          <Button asChild size="sm" className="bg-amber-600 hover:bg-amber-700 text-white">
            <Link href={`/dashboard/ssc-cgl/exam/${data.activeAttempt.id}`}>
              Resume Live Exam
            </Link>
          </Button>
        </Card>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Total Tests Attempted</p>
          <p className="text-2xl font-bold">{summary?.totalAttempts ?? 0}</p>
          <p className="text-[11px] text-muted-foreground">
            Tier 1: {summary?.tier1AttemptsCount ?? 0} · Tier 2: {summary?.tier2AttemptsCount ?? 0}
          </p>
        </Card>

        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Tier 1 Avg Score (vs UR {tier1CutoffVal})</p>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold">
              {summary?.tier1AvgScore !== null && summary?.tier1AvgScore !== undefined
                ? `${summary.tier1AvgScore}`
                : '—'}
            </p>
            <span className="text-xs text-muted-foreground">/ 200</span>
          </div>
          {summary?.tier1DeltaVsCutoff !== null && summary?.tier1DeltaVsCutoff !== undefined ? (
            <Badge
              variant="outline"
              className={`text-[10.5px] ${
                summary.tier1DeltaVsCutoff >= 0
                  ? 'border-emerald-500/35 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
                  : 'border-red-500/35 text-red-700 dark:text-red-300 bg-red-500/10'
              }`}
            >
              {summary.tier1DeltaVsCutoff >= 0
                ? `+${summary.tier1DeltaVsCutoff} vs UR Cutoff`
                : `${summary.tier1DeltaVsCutoff} below UR Cutoff`}
            </Badge>
          ) : (
            <p className="text-[11px] text-muted-foreground">Attempt a Tier 1 mock to track</p>
          )}
        </Card>

        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Tier 2 Avg Score (vs UR {tier2CutoffVal})</p>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold">
              {summary?.tier2AvgScore !== null && summary?.tier2AvgScore !== undefined
                ? `${summary.tier2AvgScore}`
                : '—'}
            </p>
            <span className="text-xs text-muted-foreground">/ 390</span>
          </div>
          {summary?.tier2DeltaVsCutoff !== null && summary?.tier2DeltaVsCutoff !== undefined ? (
            <Badge
              variant="outline"
              className={`text-[10.5px] ${
                summary.tier2DeltaVsCutoff >= 0
                  ? 'border-emerald-500/35 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
                  : 'border-red-500/35 text-red-700 dark:text-red-300 bg-red-500/10'
              }`}
            >
              {summary.tier2DeltaVsCutoff >= 0
                ? `+${summary.tier2DeltaVsCutoff} vs UR Cutoff`
                : `${summary.tier2DeltaVsCutoff} below UR Cutoff`}
            </Badge>
          ) : (
            <p className="text-[11px] text-muted-foreground">Attempt a Tier 2 mock to track</p>
          )}
        </Card>

        <Card className="p-4 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Overall Accuracy</p>
          <p className="text-2xl font-bold text-primary">{summary?.avgAccuracyPct ?? 0}%</p>
          <p className="text-[11px] text-muted-foreground">
            Best T1: {summary?.tier1BestScore ?? '—'} · Best T2: {summary?.tier2BestScore ?? '—'}
          </p>
        </Card>
      </div>

      {/* Charts + Live General (UR) Cutoff Benchmarks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Tier 1 Performance vs General (UR) Cutoff
              </h2>
              <p className="text-xs text-muted-foreground">
                Dashed line indicates latest official UR qualifying benchmark ({tier1CutoffVal}/200).
              </p>
            </div>
          </div>

          {data?.tier1TrendChart && data.tier1TrendChart.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.tier1TrendChart} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 200]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <ReferenceLine
                    y={tier1CutoffVal}
                    stroke="#dc2626"
                    strokeDasharray="6 4"
                    label={{
                      value: `UR Cutoff (${tier1CutoffVal})`,
                      position: 'insideTopRight',
                      fill: '#dc2626',
                      fontSize: 10,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground gap-2">
              <BarChart3 className="h-6 w-6 opacity-50" />
              <span>Complete a Tier 1 test to visualize your score trend against the UR cutoff.</span>
            </div>
          )}

          {/* Section Accuracy Mini Chart */}
          {data?.sectionAccuracy && (
            <div className="pt-2 border-t border-border/70">
              <p className="text-xs font-semibold mb-2 text-muted-foreground">
                Section Accuracy (%) Across All Attempts
              </p>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.sectionAccuracy.map((s) => ({
                      name: s.section === 'GENERAL_AWARENESS' ? 'GA' : s.section,
                      accuracy: s.accuracyPct,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="accuracy" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </Card>

        {/* Live General (UR) Category Cutoff Comparison Card */}
        <Card className="p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-amber-500" />
                  Official Cutoffs (General / UR)
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Benchmarks used to evaluate pass readiness.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRefreshCutoffs}
                disabled={refreshingCutoff}
                className="h-7 text-[11px] gap-1 shrink-0"
              >
                {refreshingCutoff ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                Sync Live
              </Button>
            </div>

            <div className="space-y-2.5">
              {cutoffs?.all.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className={`rounded-xl border p-3 text-xs space-y-1 ${
                    c.isLatest
                      ? 'border-primary/35 bg-primary/5'
                      : 'border-border bg-muted/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-foreground">
                      {c.examCycle} · {c.tier === 'TIER_1' ? 'Tier 1' : 'Tier 2'}
                    </span>
                    <Badge variant={c.isLatest ? 'default' : 'outline'} className="text-[10px]">
                      {c.cutoffMarks} / {c.maxMarks}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground font-medium">{c.postGroup}</p>
                  {c.notes && (
                    <p className="text-[10.5px] text-muted-foreground leading-snug">{c.notes}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <p className="text-[10.5px] text-muted-foreground border-t border-border pt-2">
            Last synced:{' '}
            {cutoffs?.tier1Latest
              ? new Date(cutoffs.tier1Latest.fetchedAt).toLocaleDateString()
              : 'Today'}{' '}
            · {cutoffs?.tier1Latest?.sourceLabel || 'ssc.gov.in'}
          </p>
        </Card>
      </div>

      {/* Two Separate Test Fields: Tier 1 & Tier 2 */}
      <Card className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-bold">Practice Test Arena</h2>
            <p className="text-xs text-muted-foreground">
              Every test draws random non-repeating questions from your full PYQ pool. Strict 2-warning anti-cheat applies.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none rounded-lg border border-border px-3 py-1.5 bg-muted/40">
            <input
              type="checkbox"
              checked={unseenFirst}
              onChange={(e) => setUnseenFirst(e.target.checked)}
              className="accent-primary"
            />
            <span>Prioritize Unseen Questions</span>
          </label>
        </div>

        <Tabs
          value={activeTierTab}
          onValueChange={(v) => setActiveTierTab(v as 'TIER_1' | 'TIER_2')}
          className="space-y-5"
        >
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="TIER_1" data-testid="ssc-tier1-tab">
              Tier 1 (Qualifying CBT)
            </TabsTrigger>
            <TabsTrigger value="TIER_2" data-testid="ssc-tier2-tab">
              Tier 2 (Merit + DEST)
            </TabsTrigger>
          </TabsList>

          {/* TIER 1 FIELD */}
          <TabsContent value="TIER_1" className="space-y-5">
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-primary text-primary-foreground">Full Tier 1 Mock</Badge>
                  <Badge variant="outline">100 Random PYQs · 60 Min Composite</Badge>
                  <Badge variant="outline">+2.00 / -0.50 Marking</Badge>
                </div>
                <h3 className="text-base font-bold">
                  SSC CGL Tier 1 Combined Examination (200 Marks)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Randomly draws 25 questions each from Reasoning, General Awareness, Quantitative Aptitude, and English Comprehension.
                </p>
              </div>
              <Button
                type="button"
                size="lg"
                onClick={() => launchExam('TIER_1', 'RANDOM_FULL')}
                data-testid="ssc-start-tier1-btn"
                className="gap-2 shrink-0"
              >
                <Play className="h-4 w-4" />
                Start Tier 1 Test
              </Button>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                Tier 1 Sectional Quick Drills (25 Random Questions)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {SECTION_DRILL_OPTIONS.map((opt) => (
                  <Card key={opt.section} className="p-4 flex flex-col justify-between gap-3 hover:border-primary/40 transition-colors">
                    <div>
                      <p className="text-sm font-bold">{opt.label}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {opt.count} Qs · {opt.minutes} min · +2 / -0.5
                      </p>
                    </div>
                    {opt.section === 'ENGLISH' ? (
                      <div className="space-y-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => launchExam('TIER_1', 'SECTIONAL', 'ENGLISH', 'MIXED')}
                          className="w-full text-xs"
                        >
                          Mixed English (20 + 5 Passage)
                        </Button>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              launchExam('TIER_1', 'SECTIONAL', 'ENGLISH', 'STANDALONE_ONLY')
                            }
                            className="h-7 text-[11px] border border-border/70 px-1.5"
                          >
                            Grammar (25)
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              launchExam('TIER_1', 'SECTIONAL', 'ENGLISH', 'PASSAGE_ONLY')
                            }
                            className="h-7 text-[11px] border border-border/70 px-1.5"
                          >
                            Passages (5)
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => launchExam('TIER_1', 'SECTIONAL', opt.section)}
                        className="w-full text-xs"
                      >
                        Launch {opt.label.split(' ')[0]} Drill
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          </TabsContent>

          {/* TIER 2 FIELD */}
          <TabsContent value="TIER_2" className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-2xl border border-primary/30 bg-primary/5 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-primary text-primary-foreground">Tier 2 Paper-I Full</Badge>
                    <Badge variant="outline">150 Random PYQs · 135 Min Section-Locked</Badge>
                    <Badge variant="outline">+3.00 / -1.00 Marking</Badge>
                  </div>
                  <h3 className="text-base font-bold">
                    SSC CGL Tier 2 Paper-I Session I (390 Merit + 60 Computer)
                  </h3>
                  <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                    <li><strong>Section I (60 min):</strong> Math (30 Qs) + Reasoning (30 Qs) — 180 Marks</li>
                    <li><strong>Section II (60 min):</strong> English (45 Qs) + General Awareness (25 Qs) — 210 Marks</li>
                    <li><strong>Section III Mod-1 (15 min):</strong> Computer Knowledge (20 Qs) — 60 Marks (Qualifying ≥30%)</li>
                  </ul>
                </div>
                <div>
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => launchExam('TIER_2', 'RANDOM_FULL')}
                    data-testid="ssc-start-tier2-btn"
                    className="gap-2"
                  >
                    <Play className="h-4 w-4" />
                    Start Tier 2 Paper-I Test
                  </Button>
                </div>
              </div>

              {/* DEST Typing Speed Test Card */}
              <div className="rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Keyboard className="h-5 w-5 text-primary" />
                    <Badge variant="secondary">Session II · Sec III Mod-2</Badge>
                  </div>
                  <h3 className="text-base font-bold">Data Entry Speed Test (DEST)</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    15-minute strict typing test targeting ~2,000 key depressions with UR error-rate check (≤ 20%) and paste disabled.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => launchExam('TIER_2', 'DEST_TYPING')}
                  data-testid="ssc-start-dest-btn"
                  className="w-full gap-2"
                >
                  <Keyboard className="h-4 w-4" />
                  Start 15-Min DEST
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="text-xs font-semibold text-muted-foreground">Tier 2 Computer Drill:</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => launchExam('TIER_2', 'SECTIONAL', 'COMPUTER')}
                className="text-xs"
              >
                Computer Knowledge (20 Qs · +3 / -1)
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </Card>

      {/* Historical Test Attempts Log */}
      <Card className="p-5 space-y-4 overflow-x-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-primary" />
            Historical Test Attempts
          </h2>
          <span className="text-xs text-muted-foreground">
            Last {data?.recentAttempts.length || 0} completed tests
          </span>
        </div>

        {data?.recentAttempts && data.recentAttempts.length > 0 ? (
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border text-muted-foreground text-left">
                <th className="py-2 pr-3">Test</th>
                <th className="py-2 px-2">Tier</th>
                <th className="py-2 px-2 text-center">Score (+ / -)</th>
                <th className="py-2 px-2 text-center">vs UR Cutoff</th>
                <th className="py-2 px-2 text-center">Proctoring</th>
                <th className="py-2 pl-2 text-right">Solutions</th>
              </tr>
            </thead>
            <tbody>
              {data.recentAttempts.map((att) => (
                <tr key={att.id} className="border-b border-border/60 last:border-0">
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-foreground">{att.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(att.submittedAt).toLocaleString()}
                    </p>
                  </td>
                  <td className="py-2.5 px-2">
                    <Badge variant="outline" className="text-[10px]">
                      {att.tier === 'TIER_1' ? 'Tier 1' : 'Tier 2'}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <span className="font-bold text-primary">
                      {att.netScore} / {att.maxMarks}
                    </span>
                    {att.mode !== 'DEST_TYPING' && (
                      <span className="block text-[10.5px] text-muted-foreground">
                        +{att.positiveMarks} / -{att.negativeMarks} ({att.accuracyPct}%)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    {att.cutoffDelta !== null ? (
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          att.cutoffDelta >= 0
                            ? 'border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            : 'border-red-500/35 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {att.cutoffDelta >= 0 ? `+${att.cutoffDelta}` : att.cutoffDelta}
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    {att.status === 'AUTO_SUBMITTED_CHEAT' ? (
                      <Badge variant="destructive" className="text-[10px] gap-1">
                        <ShieldAlert className="h-3 w-3" /> Cheat Auto-Submit ({att.violationsCount})
                      </Badge>
                    ) : att.status === 'TIME_UP' ? (
                      <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-600 gap-1">
                        <AlertTriangle className="h-3 w-3" /> Time Up
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-600 gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Clean
                      </Badge>
                    )}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <SscAssessmentActions
                        attemptId={att.id}
                        attemptTitle={att.title}
                        compact
                      />
                      <Button variant="outline" size="sm" asChild className="h-7 text-xs">
                        <Link href={`/dashboard/ssc-cgl/review/${att.id}`}>Review</Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-xs text-muted-foreground py-6 text-center">
            No SSC CGL attempts recorded yet. Choose Tier 1 or Tier 2 above to launch your first mock test.
          </p>
        )}
      </Card>
    </div>
  );
}
