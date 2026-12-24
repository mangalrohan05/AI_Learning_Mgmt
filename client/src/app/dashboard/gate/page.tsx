'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import {
  api,
  GateDashboardResponse,
  GateQuestionType,
  GateStream,
} from '@/lib/api';
import { SscAssessmentActions } from '@/components/ssc-cgl/SscAssessmentActions';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileCheck2,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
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

export default function GatePrepHubPage() {
  const router = useRouter();
  const { getToken } = useAppAuth();

  const [stream, setStream] = useState<GateStream>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('stream') === 'DA') return 'DA';
    }
    return 'CSE';
  });

  const [data, setData] = useState<GateDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingCutoff, setRefreshingCutoff] = useState(false);
  const [unseenFirst, setUnseenFirst] = useState(true);

  const [selectedYearPaper, setSelectedYearPaper] = useState('');
  const [drillSubject, setDrillSubject] = useState('');
  const [drillType, setDrillType] = useState<'ALL' | GateQuestionType>('ALL');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await api.getGateDashboard(token, stream);
      setData(res);
      if (res.yearPapers.length > 0) {
        setSelectedYearPaper(res.yearPapers[0]!.paperCode);
      } else {
        setSelectedYearPaper('');
      }
      const subjects = res.poolStats.streams[stream].subjects;
      if (subjects.length > 0) {
        setDrillSubject(subjects[1] || subjects[0]!);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load GATE dashboard');
    } finally {
      setLoading(false);
    }
  }, [getToken, stream]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleRefreshCutoffs() {
    setRefreshingCutoff(true);
    try {
      const token = await getToken();
      if (!token) return;
      await api.refreshGateCutoffs(token);
      await loadDashboard();
      toast.success('Official GATE qualifying cutoff benchmarks verified.');
    } catch (err: any) {
      toast.error(err?.message || 'Could not refresh GATE cutoffs');
    } finally {
      setRefreshingCutoff(false);
    }
  }

  function launchTest(params: {
    mode: 'FULL_MOCK' | 'YEAR_PAPER' | 'SUBJECT_DRILL';
    targetSubject?: string;
    targetPaperCode?: string;
    questionTypeFilter?: 'ALL' | GateQuestionType;
  }) {
    const qs = new URLSearchParams({
      stream,
      mode: params.mode,
      unseenFirst: String(unseenFirst),
    });
    if (params.targetSubject) qs.set('subject', params.targetSubject);
    if (params.targetPaperCode) qs.set('paperCode', params.targetPaperCode);
    if (params.questionTypeFilter) qs.set('type', params.questionTypeFilter);
    router.push(`/dashboard/gate/exam/launch?${qs.toString()}`);
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  const streamMeta = data?.poolStats.streams[stream];
  const streamTotalQs = data?.poolStats.byStream[stream] ?? 0;
  const activeSubjects = streamMeta?.subjects || [];
  const latestCutoff = data?.cutoffs.latestByStream[stream];

  return (
    <div className="space-y-6 pb-10">
      {/* Studio Banner + 2-Sector Switcher */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-primary/10 via-card to-sky-500/10 p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-0.5 text-xs font-semibold text-primary">
              <Cpu className="h-3.5 w-3.5" />
              Authentic IIT / IISc TCS iON GATE Simulator
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              GATE CSE / IT &amp; GATE DA Prep
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Dedicated exam preparation for <strong>GATE CSE / IT (CS)</strong> &amp;{' '}
              <strong>GATE Data Science &amp; AI (DA)</strong> — featuring MCQ (−1/3, −2/3), MSQ &amp;
              NAT (0 negative), built-in Scientific Calculator &amp; Virtual NAT Keypad.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-border bg-background/80 p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setStream('CSE')}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  stream === 'CSE'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                GATE CSE / IT ({data?.poolStats.byStream.CSE ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setStream('DA')}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  stream === 'DA'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                GATE DA ({data?.poolStats.byStream.DA ?? 0})
              </button>
            </div>

            <Link href="/dashboard/gate/question-bank">
              <Button variant="outline" className="gap-2 bg-background/90">
                <Database className="h-4 w-4 text-primary" />
                Question Bank ({data?.poolStats.totalQuestions ?? 0} PYQs)
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Resume Active In-Progress Exam Banner */}
      {data?.activeAttempt && (
        <Card className="p-4 border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="text-sm">
              <strong>Active {data.activeAttempt.stream} Session In Progress:</strong>{' '}
              {data.activeAttempt.title} (
              {Math.floor(data.activeAttempt.remainingSeconds / 60)}m remaining)
            </div>
          </div>
          <Link href={`/dashboard/gate/exam/${data.activeAttempt.id}`}>
            <Button size="sm" className="gap-1.5">
              <Play className="h-3.5 w-3.5" />
              Resume Test
            </Button>
          </Link>
        </Card>
      )}

      {/* KPI Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{streamMeta?.shortTitle} Pool</span>
            <Database className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{streamTotalQs} Qs</div>
          <div className="text-xs text-muted-foreground">
            {data?.yearPapers.length ?? 0} official full-shift archives
          </div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Average Normalized Score</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {data?.overview.avgNormalizedScore !== null &&
            data?.overview.avgNormalizedScore !== undefined
              ? `${data.overview.avgNormalizedScore} / 100`
              : '—'}
          </div>
          <div className="text-xs text-muted-foreground">
            Best: {data?.overview.bestNormalizedScore ?? '—'} ·{' '}
            {data?.overview.totalAttempts ?? 0} completed tests
          </div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Official GEN Qualifying Cutoff</span>
            <Target className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {data?.overview.genCutoff ?? '—'}{' '}
            <span className="text-xs font-normal text-muted-foreground">/ 100</span>
          </div>
          <div className="text-xs text-muted-foreground">
            {latestCutoff
              ? `GATE ${latestCutoff.examYear} (${latestCutoff.organizingInstitute}) · IIT Target: ${latestCutoff.iitTargetMarks}`
              : 'Official baseline'}
          </div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Overall Accuracy</span>
            <Award className="h-4 w-4 text-sky-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {data?.overview.avgAccuracyPct ?? 0}%
          </div>
          <div className="text-xs text-muted-foreground">
            {data?.overview.deltaVsCutoff !== null && data?.overview.deltaVsCutoff !== undefined
              ? `Delta vs GEN cutoff: ${data.overview.deltaVsCutoff >= 0 ? '+' : ''}${data.overview.deltaVsCutoff}`
              : 'Attempt a full mock to benchmark'}
          </div>
        </Card>
      </div>

      {/* Launch Section: 3 Test Modes */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Launch {streamMeta?.title} Exam Terminal
          </h2>
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={unseenFirst}
              onChange={(e) => setUnseenFirst(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary"
            />
            Prioritize unseen PYQs first
          </label>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Card 1: Full Length 65Q / 180m Official Mock */}
          <Card className="p-5 flex flex-col justify-between space-y-4 border-primary/25 bg-gradient-to-b from-primary/5 to-card">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge className="bg-primary text-primary-foreground">Official 180-Min Pattern</Badge>
                <Clock className="h-4 w-4 text-primary" />
              </div>
              <h3 className="font-bold text-base">Full-Length Weighted Mock</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Draws <strong>65 questions (100 marks)</strong> following exact IIT/IISc ratio:
                10 General Aptitude (5×1m + 5×2m) + 55 Core {stream === 'CSE' ? 'CS' : 'DA'} (25×1m
                + 30×2m) mixing MCQ, MSQ &amp; NAT.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => launchTest({ mode: 'FULL_MOCK' })}
              className="w-full gap-2 font-semibold"
            >
              <Play className="h-4 w-4" />
              Start 3-Hour Mock Test
            </Button>
          </Card>

          {/* Card 2: Official Historical Year Shift Paper */}
          <Card className="p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge variant="secondary">Official Archive Shifts</Badge>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </div>
              <h3 className="font-bold text-base">Official Past Paper Shift</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Attempt a specific chronological GATE {stream} exam paper (e.g. GATE 2024 IISc, 2025
                IIT Roorkee, 2026 Shifts).
              </p>
              <select
                value={selectedYearPaper}
                onChange={(e) => setSelectedYearPaper(e.target.value)}
                className="w-full h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground mt-1"
              >
                {(data?.yearPapers || []).map((p) => (
                  <option key={p.paperCode} value={p.paperCode}>
                    {p.shiftLabel} ({p.questionCount} Qs · {p.totalMarks}M · MSQ:{p.msqCount} · NAT:
                    {p.natCount})
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!selectedYearPaper}
              onClick={() =>
                launchTest({ mode: 'YEAR_PAPER', targetPaperCode: selectedYearPaper })
              }
              className="w-full gap-2 font-semibold"
            >
              <FileCheck2 className="h-4 w-4" />
              Simulate Selected Shift
            </Button>
          </Card>

          {/* Card 3: Subject & Type Drill */}
          <Card className="p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge variant="outline">Targeted Practice</Badge>
                <BookOpen className="h-4 w-4 text-muted-foreground" />
              </div>
              <h3 className="font-bold text-base">Subject &amp; Format Drill</h3>
              <div className="space-y-2 pt-1">
                <select
                  value={drillSubject}
                  onChange={(e) => setDrillSubject(e.target.value)}
                  className="w-full h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  {activeSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s} ({data?.poolStats.byStreamAndSubject[stream]?.[s] ?? 0} Qs)
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  {(['ALL', 'MCQ', 'MSQ', 'NAT'] as const).map((qt) => (
                    <button
                      key={qt}
                      type="button"
                      onClick={() => setDrillType(qt)}
                      className={`flex-1 rounded border py-1 text-[11px] font-semibold cursor-pointer ${
                        drillType === qt
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {qt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={!drillSubject}
              onClick={() =>
                launchTest({
                  mode: 'SUBJECT_DRILL',
                  targetSubject: drillSubject,
                  questionTypeFilter: drillType,
                })
              }
              className="w-full gap-2 font-semibold"
            >
              <Play className="h-4 w-4" />
              Start 20-Q Drill
            </Button>
          </Card>
        </div>
      </div>

      {/* Analytics Row: Trend vs Cutoff + Subject Mastery */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Normalized Mock Score Trend vs Official GEN Cutoff
            </h2>
            <span className="text-xs text-muted-foreground">Out of 100 marks</span>
          </div>
          {data && data.trendChart.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.trendChart}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <ReferenceLine
                    y={data.overview.genCutoff}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: `GEN Cutoff (${data.overview.genCutoff})`, fontSize: 11 }}
                  />
                  <ReferenceLine
                    y={data.overview.iitTarget}
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    label={{ value: `IIT Target (${data.overview.iitTarget})`, fontSize: 11 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg p-6">
              <TrendingUp className="h-7 w-7 mb-2 opacity-50" />
              Complete your first GATE {stream} Full Mock or Official Shift paper to plot your score
              curve against official IIT/IISc qualifying cutoffs.
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Subject Accuracy Profile ({stream})
            </h2>
          </div>
          {data && data.subjectPerformance.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.subjectPerformance} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <YAxis dataKey="subject" type="category" width={135} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="accuracyPct" fill="#0d9488" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg p-6">
              <Database className="h-7 w-7 mb-2 opacity-50" />
              Subject-level strength bars appear after your first completed mock or drill.
            </div>
          )}
        </Card>
      </div>

      {/* Official Category Cutoff Benchmarks */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-sm">
              Official GATE Qualifying Cutoffs (GEN / OBC-NCL / SC-ST) &amp; IIT Target Benchmarks
            </h2>
            <p className="text-xs text-muted-foreground">
              Verified official scorecards out of 100 marks for GATE CS and GATE DA.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={refreshingCutoff}
            onClick={handleRefreshCutoffs}
            className="gap-1.5 text-xs"
          >
            {refreshingCutoff ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Verify Cutoffs
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Exam &amp; Stream</th>
                <th className="py-2 px-3 font-medium">Organizing Institute</th>
                <th className="py-2 px-3 font-medium">GEN Cutoff</th>
                <th className="py-2 px-3 font-medium">OBC-NCL / EWS</th>
                <th className="py-2 px-3 font-medium">SC / ST / PwD</th>
                <th className="py-2 pl-3 font-medium">Top IIT Target</th>
              </tr>
            </thead>
            <tbody>
              {(data?.cutoffs.all || [])
                .filter((c) => c.stream === stream)
                .map((c) => (
                  <tr key={c.id} className="border-b border-border/50 last:border-b-0">
                    <td className="py-2.5 pr-3 font-semibold">
                      GATE {c.examYear} ({c.stream === 'CSE' ? 'CS' : 'DA'})
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">{c.organizingInstitute}</td>
                    <td className="py-2.5 px-3 font-bold tabular-nums">{c.generalCutoff}</td>
                    <td className="py-2.5 px-3 tabular-nums">{c.obcEwsCutoff}</td>
                    <td className="py-2.5 px-3 tabular-nums">{c.scStPwdCutoff}</td>
                    <td className="py-2.5 pl-3 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {c.iitTargetMarks}+
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Historical Attempts */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">
            Historical GATE {stream} Test Attempts &amp; Exports
          </h2>
          <span className="text-xs text-muted-foreground">
            Download reports or send mistakes directly to AI LMS courses
          </span>
        </div>

        {!data || data.recentAttempts.length === 0 ? (
          <p className="text-xs text-muted-foreground py-6 text-center">
            No completed GATE {stream} attempts yet. Launch a full mock or shift test above!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Attempt Title</th>
                  <th className="py-2 px-3 font-medium">Net Score</th>
                  <th className="py-2 px-3 font-medium">Accuracy</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 pl-3 font-medium text-right">Actions &amp; Export</th>
                </tr>
              </thead>
              <tbody>
                {data.recentAttempts.map((att) => (
                  <tr key={att.id} className="border-b border-border/50 last:border-b-0">
                    <td className="py-3 pr-3">
                      <Link
                        href={`/dashboard/gate/review/${att.id}`}
                        className="font-semibold hover:text-primary transition-colors block"
                      >
                        {att.title}
                      </Link>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(att.submittedAt).toLocaleString()}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-bold tabular-nums">
                      {att.netScore.toFixed(2)} / {att.maxMarks}
                      {att.cutoffDelta !== null && (
                        <span
                          className={`block text-[11px] font-medium ${
                            att.cutoffDelta >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {att.cutoffDelta >= 0 ? `+${att.cutoffDelta}` : att.cutoffDelta} vs GEN
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 tabular-nums">{att.accuracyPct.toFixed(1)}%</td>
                    <td className="py-3 px-3">
                      <Badge
                        variant={
                          att.status === 'AUTO_SUBMITTED_CHEAT' ? 'destructive' : 'secondary'
                        }
                        className="text-[10px]"
                      >
                        {att.status.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <Link href={`/dashboard/gate/review/${att.id}`}>
                          <Button size="sm" variant="outline" className="text-xs h-8">
                            Review Solutions
                          </Button>
                        </Link>
                        <SscAssessmentActions
                          attemptId={att.id}
                          attemptTitle={att.title}
                          compact
                          examDomain="gate"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
