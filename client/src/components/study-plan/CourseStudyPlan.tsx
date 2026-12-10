'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, PacePreference, StudyPhase, StudyPlanData } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/ui/markdown';
import {
  PHASE_META,
  resolveNodePhase,
  StudyPlanFlowchart,
} from '@/components/study-plan/StudyPlanFlowchart';
import { StudyPlanRoadway } from '@/components/study-plan/StudyPlanRoadway';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  GitBranch,
  Lightbulb,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

type PlannerView = 'split' | 'flowchart' | 'list';
type SpanPreset = '1_month' | '2_week' | 'custom';

const HORIZON_LABEL: Record<string, string> = {
  SPRINT: 'Exam Sprint',
  BALANCED: 'Balanced Roadmap',
  EXTENDED_MASTERY: 'Extended Mastery',
};

export function CourseStudyPlan({
  courseId,
  refreshTrigger = 0,
}: {
  courseId: string;
  refreshTrigger?: number;
}) {
  const { getToken } = useAppAuth();
  const [plans, setPlans] = useState<StudyPlanData[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [viewMode, setViewMode] = useState<PlannerView>('split');
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null);

  // Form fields
  const [spanPreset, setSpanPreset] = useState<SpanPreset>('1_month');
  const [hoursPerWeek, setHoursPerWeek] = useState(6);
  const [examDate, setExamDate] = useState('');
  const [pacePreference, setPacePreference] = useState<PacePreference>('adaptive');
  const [goal, setGoal] = useState('');

  const loadPlans = useCallback(
    async (selectNewest = false) => {
      setLoading(true);
      try {
        const token = await getToken();
        if (!token) return;
        const list = await api.getStudyPlans(token, courseId);
        setPlans(list);
        if (list.length === 0) {
          setActivePlanId(null);
          setShowForm(true);
        } else if (selectNewest) {
          setActivePlanId(list[list.length - 1]!.id);
          setShowForm(false);
        } else {
          setActivePlanId((prev) =>
            prev && list.some((p) => p.id === prev) ? prev : list[0]!.id
          );
        }
      } catch (err: any) {
        toast.error(err.message || 'Failed to load study plans');
      } finally {
        setLoading(false);
      }
    },
    [courseId, getToken]
  );

  useEffect(() => {
    loadPlans(refreshTrigger > 0);
  }, [loadPlans, refreshTrigger]);

  const studyPlan = useMemo(
    () => plans.find((p) => p.id === activePlanId) || plans[0] || null,
    [plans, activePlanId]
  );

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const spanDays =
        spanPreset === '2_week' ? 14 : spanPreset === '1_month' ? 30 : undefined;
      const label =
        spanPreset === '2_week'
          ? '2-Week Focused Sprint'
          : spanPreset === '1_month'
            ? '1-Month Mastery Plan'
            : examDate
              ? `Target Plan (${examDate})`
              : 'Custom Study Roadmap';

      const created = await api.createStudyPlan(token, courseId, {
        hoursPerWeek: Number(hoursPerWeek),
        examDate: spanPreset === 'custom' ? examDate || undefined : undefined,
        spanDays,
        spanKey: spanPreset,
        label,
        pacePreference,
        goal: goal.trim() || undefined,
      });

      const refreshed = await api.getStudyPlans(token, courseId);
      setPlans(refreshed);
      setActivePlanId(created.id);
      setShowForm(false);
      toast.success(`${created.label || 'Study plan'} and flowchart ready`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate study plan');
    } finally {
      setGenerating(false);
    }
  }

  async function handleDeletePlan(planId: string) {
    setDeletingPlanId(planId);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await api.deleteStudyPlan(token, courseId, planId);
      const nextList = plans.filter((p) => p.id !== planId);
      setPlans(nextList);
      if (activePlanId === planId) {
        setActivePlanId(nextList[0]?.id || null);
      }
      if (nextList.length === 0) setShowForm(true);
      toast.success('Study plan removed');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete study plan');
    } finally {
      setDeletingPlanId(null);
    }
  }

  async function handleToggleTask(
    scheduleIndex: number,
    taskIndex: number,
    completed: boolean
  ) {
    if (!studyPlan) return;
    const targetPlanId = studyPlan.id;
    const prevPlans = plans;

    setPlans((curr) =>
      curr.map((p) => {
        if (p.id !== targetPlanId) return p;
        const nextSchedule = p.plan.weeklySchedule.map((item, sIdx) => {
          if (sIdx !== scheduleIndex) return item;
          const flags = item.tasks.map((_, tIdx) =>
            tIdx === taskIndex ? completed : Boolean(item.completedTasks?.[tIdx])
          );
          return { ...item, completedTasks: flags };
        });
        return { ...p, plan: { ...p.plan, weeklySchedule: nextSchedule } };
      })
    );

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      const updated = await api.toggleStudyPlanTask(token, courseId, {
        planId: targetPlanId,
        scheduleIndex,
        taskIndex,
        completed,
      });
      setPlans((curr) => curr.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err: any) {
      setPlans(prevPlans);
      toast.error(err.message || 'Failed to update task');
    }
  }

  // Real-time telemetry computed for the selected span plan
  const telemetry = useMemo(() => {
    if (!studyPlan) return null;
    const schedule = studyPlan.plan.weeklySchedule || [];
    let totalTasks = 0;
    let completedTasks = 0;
    let totalHours = 0;
    let completedHoursEquivalent = 0;
    let mockCount = 0;
    let revisionCount = 0;

    const phaseHours: Record<StudyPhase, number> = {
      learn: 0,
      practice: 0,
      revision: 0,
      mock_exam: 0,
      final_review: 0,
    };

    schedule.forEach((item, idx) => {
      const count = item.tasks.length;
      const done = item.tasks.filter((_, tIdx) =>
        Boolean(item.completedTasks?.[tIdx])
      ).length;
      totalTasks += count;
      completedTasks += done;
      const hrs = item.estimatedHours || 0;
      totalHours += hrs;
      if (count > 0) {
        completedHoursEquivalent += hrs * (done / count);
      }

      const phase = resolveNodePhase(item, idx, schedule.length);
      phaseHours[phase] = Number((phaseHours[phase] + hrs).toFixed(1));
      if (phase === 'mock_exam') mockCount += 1;
      if (phase === 'revision') revisionCount += 1;
    });

    const pct =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      totalTasks,
      completedTasks,
      pct,
      totalHours: Number(totalHours.toFixed(1)),
      completedHours: Number(completedHoursEquivalent.toFixed(1)),
      mockCount: studyPlan.plan.metadata?.mockExamsPlanned ?? mockCount,
      revisionCount: studyPlan.plan.metadata?.revisionCyclesPlanned ?? revisionCount,
      phaseHours,
    };
  }, [studyPlan]);

  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-2 max-w-6xl">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold tracking-tight">
            Multi-Span Study Planner
          </h3>
          <p className="text-xs text-muted-foreground">
            Switch between 1-month mastery, 2-week sprints, or evaluation remediation roadmaps
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {studyPlan && !showForm && (
            <>
              <div className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    viewMode === 'split'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <GitBranch className="h-3 w-3 text-primary" />
                  Split View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('flowchart')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    viewMode === 'flowchart'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Flowchart
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    viewMode === 'list'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ListChecks className="h-3 w-3" />
                  Checklist
                </button>
              </div>

              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 h-8 text-xs"
                onClick={() => setShowForm(true)}
              >
                <Plus className="h-3.5 w-3.5 text-primary" />
                <span>Add / Recalibrate Span</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Saved Multi-Span Switcher Pills */}
      {plans.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {plans.map((p) => {
            const isSelected = p.id === studyPlan?.id && !showForm;
            return (
              <div
                key={p.id}
                className={`inline-flex items-center rounded-xl border text-xs transition-all ${
                  isSelected
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : 'border-border bg-card/75 text-foreground hover:border-primary/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActivePlanId(p.id);
                    setShowForm(false);
                  }}
                  className="px-3 py-1.5 font-medium flex items-center gap-1.5"
                >
                  <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{p.label || p.plan.title}</span>
                  {p.plan.metadata?.daysRemaining && (
                    <span
                      className={`text-[10px] opacity-80 ${
                        isSelected ? 'text-primary-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      ({p.plan.metadata.daysRemaining}d)
                    </span>
                  )}
                </button>
                {plans.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Delete ${p.label || 'study plan'}`}
                    disabled={deletingPlanId === p.id}
                    onClick={() => handleDeletePlan(p.id)}
                    className={`pr-2 py-1.5 opacity-70 hover:opacity-100 transition-opacity ${
                      isSelected ? 'text-primary-foreground' : 'text-muted-foreground hover:text-destructive'
                    }`}
                  >
                    {deletingPlanId === p.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Planning Setup Form */}
      {showForm && (
        <Card className="border-border bg-card/75 backdrop-blur-sm p-5 sm:p-6 max-w-3xl">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-1">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <CalendarCheck className="h-4 w-4 text-primary" />
                <span>Create or update a study plan span</span>
              </h4>
              <p className="text-xs text-muted-foreground">
                Keep separate roadmaps (e.g. a 1-Month overview and a 2-Week intensive sprint) calibrated across your notes, weak quiz areas, and mock tests.
              </p>
            </div>

            {/* Time Span Presets */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground block">
                Time-span preset
              </label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: '1_month', label: '1 Month (30 Days)' },
                    { key: '2_week', label: '2 Weeks (14 Days)' },
                    { key: 'custom', label: 'Custom Exam Date' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setSpanPreset(preset.key)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      spanPreset === preset.key
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background/70 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">
                  Hours per week
                </label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={hoursPerWeek}
                  onChange={(e) => setHoursPerWeek(Number(e.target.value))}
                  required
                  className="h-9 text-xs"
                />
              </div>

              {spanPreset === 'custom' && (
                <div>
                  <label className="text-xs font-medium text-foreground block mb-1">
                    Exam or deadline (optional)
                  </label>
                  <Input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              )}

              <div className={spanPreset === 'custom' ? '' : 'sm:col-span-2'}>
                <label className="text-xs font-medium text-foreground block mb-1">
                  Strategy emphasis
                </label>
                <select
                  value={pacePreference}
                  onChange={(e) => setPacePreference(e.target.value as PacePreference)}
                  aria-label="Study strategy emphasis"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="adaptive">Auto-Balanced (Smart Fit)</option>
                  <option value="revision_heavy">Extra Spaced Revision</option>
                  <option value="exam_focused">Mock Exams &amp; Speed</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground block mb-1">
                Goal or priority topics (optional)
              </label>
              <Textarea
                placeholder="e.g. Finish core concepts early, schedule spaced review passes, and take two mock exams"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                rows={2}
                maxLength={400}
                className="text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {plans.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </Button>
              )}
              <Button type="submit" size="sm" disabled={generating} className="gap-1.5">
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{generating ? 'Calibrating roadmap...' : 'Generate Plan'}</span>
              </Button>
            </div>
          </form>
        </Card>
      )}

      {studyPlan && !showForm && telemetry && (
        <div className="space-y-6">
          {/* Diagrammatic Zigzag Study Roadway Add-on (Top Visual) */}
          <StudyPlanRoadway
            schedule={studyPlan.plan.weeklySchedule}
            onToggleTask={handleToggleTask}
          />

          {/* Strategy Summary & Live Progress Dashboard */}
          <Card className="relative overflow-hidden border-border bg-card/75 backdrop-blur-sm p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  {studyPlan.label && (
                    <Badge variant="secondary" className="text-[11px] font-semibold">
                      {studyPlan.label}
                    </Badge>
                  )}
                  {studyPlan.plan.metadata?.horizonProfile && (
                    <Badge className="bg-primary/12 text-primary border-primary/25 hover:bg-primary/15 text-[11px]">
                      {HORIZON_LABEL[studyPlan.plan.metadata.horizonProfile] ||
                        studyPlan.plan.metadata.horizonProfile}
                    </Badge>
                  )}
                  <Badge variant="outline" className="text-[10px]">
                    Updated {new Date(studyPlan.updatedAt).toLocaleDateString()}
                  </Badge>
                </div>

                <h2 className="text-lg font-bold tracking-tight text-foreground">
                  {studyPlan.plan.title}
                </h2>
                <Markdown
                  content={studyPlan.plan.overview}
                  className="text-xs text-muted-foreground leading-relaxed"
                />

                {studyPlan.plan.metadata?.strategyRationale && (
                  <p className="text-[11.5px] text-foreground/85 bg-muted/50 border border-border/70 rounded-xl px-3 py-2 leading-relaxed">
                    {studyPlan.plan.metadata.strategyRationale}
                  </p>
                )}
              </div>

              {/* Live SVG Completion Dial + Key Metrics */}
              <div className="flex items-center gap-4 shrink-0 rounded-2xl border border-border/80 bg-background/60 p-4">
                <div className="relative flex h-20 w-20 items-center justify-center">
                  <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                    <circle
                      cx="40"
                      cy="40"
                      r="33"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      className="text-muted/70"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="33"
                      fill="none"
                      stroke="hsl(var(--primary))"
                      strokeWidth="7"
                      strokeDasharray={2 * Math.PI * 33}
                      strokeDashoffset={
                        2 * Math.PI * 33 * (1 - telemetry.pct / 100)
                      }
                      strokeLinecap="round"
                      className="transition-all duration-500 ease-out"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <span className="text-base font-bold text-foreground block leading-none">
                      {telemetry.pct}%
                    </span>
                    <span className="text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5 block">
                      Done
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>
                      {telemetry.completedTasks}/{telemetry.totalTasks} tasks
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    <span>
                      {telemetry.completedHours} / {telemetry.totalHours} hrs
                    </span>
                  </div>
                  <div className="flex items-center gap-3 pt-0.5 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <RotateCcw className="h-3 w-3 text-violet-500" />
                      {telemetry.revisionCount} revisions
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Timer className="h-3 w-3 text-amber-500" />
                      {telemetry.mockCount} mocks
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Stacked Time-Allocation Bar Across Phases */}
            {telemetry.totalHours > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Hours allocated across study modes
                  </span>
                  <span>
                    {studyPlan.plan.metadata?.daysRemaining
                      ? `${studyPlan.plan.metadata.daysRemaining} days horizon`
                      : `${telemetry.totalHours}h planned`}
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted/60">
                  {(Object.keys(PHASE_META) as StudyPhase[]).map((phase) => {
                    const hrs = telemetry.phaseHours[phase] || 0;
                    if (hrs <= 0) return null;
                    const widthPct = (hrs / telemetry.totalHours) * 100;
                    return (
                      <div
                        key={phase}
                        title={`${PHASE_META[phase].label}: ${hrs}h`}
                        style={{ width: `${widthPct}%` }}
                        className={`${PHASE_META[phase].barClass} transition-all duration-500 first:rounded-l-full last:rounded-r-full`}
                      />
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                  {(Object.keys(PHASE_META) as StudyPhase[]).map((phase) => {
                    const hrs = telemetry.phaseHours[phase] || 0;
                    if (hrs <= 0) return null;
                    return (
                      <span key={phase} className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${PHASE_META[phase].dotClass}`}
                        />
                        {PHASE_META[phase].shortLabel}:{' '}
                        <strong className="text-foreground">{hrs}h</strong>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* Real-Time Interactive Flowchart View */}
          {(viewMode === 'split' || viewMode === 'flowchart') && (
            <StudyPlanFlowchart
              schedule={studyPlan.plan.weeklySchedule}
              onToggleTask={handleToggleTask}
            />
          )}

          {/* Full Detailed Checklist Breakdown */}
          {(viewMode === 'split' || viewMode === 'list') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Detailed Stage Checklist
                </h4>
                <span className="text-xs text-muted-foreground">
                  {telemetry.completedTasks} / {telemetry.totalTasks} tasks completed
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {studyPlan.plan.weeklySchedule.map((item, idx) => {
                  const phase = resolveNodePhase(
                    item,
                    idx,
                    studyPlan.plan.weeklySchedule.length
                  );
                  const meta = PHASE_META[phase];
                  const doneCount = item.tasks.filter((_, tIdx) =>
                    Boolean(item.completedTasks?.[tIdx])
                  ).length;
                  const stageComplete =
                    item.tasks.length > 0 && doneCount === item.tasks.length;

                  return (
                    <Card
                      key={item.id || idx}
                      className={`border-border bg-card/65 p-4 space-y-2.5 transition-colors ${
                        stageComplete ? 'border-emerald-500/35' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                              {item.period}
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${meta.badgeClass}`}
                            >
                              {item.milestoneTag || meta.shortLabel}
                            </Badge>
                          </div>
                          <h5 className="text-sm font-semibold leading-snug">
                            {item.topic}
                          </h5>
                        </div>
                        <span className="flex items-center gap-1 text-[11px] text-muted-foreground shrink-0">
                          <Clock className="h-3 w-3" />
                          ~{item.estimatedHours}h
                        </span>
                      </div>

                      {item.focusSummary && (
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {item.focusSummary}
                        </p>
                      )}

                      <div className="space-y-1.5 pt-1">
                        {item.tasks.map((task, taskIdx) => {
                          const checked = Boolean(item.completedTasks?.[taskIdx]);
                          return (
                            <label
                              key={taskIdx}
                              className="flex items-start gap-2 text-xs cursor-pointer select-none"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  handleToggleTask(idx, taskIdx, e.target.checked)
                                }
                                className="mt-0.5 accent-emerald-600"
                              />
                              <span
                                className={
                                  checked
                                    ? 'line-through text-muted-foreground'
                                    : 'text-foreground/90'
                                }
                              >
                                {task}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* High-Yield Execution Tips */}
          {studyPlan.plan.tips && studyPlan.plan.tips.length > 0 && (
            <Card className="border-border bg-card/65 p-4 sm:p-5 space-y-2">
              <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                <span>Execution &amp; Exam Tips</span>
              </h4>
              <ul className="space-y-1 text-xs text-muted-foreground list-disc list-inside">
                {studyPlan.plan.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
