import type React from 'react';
import type { StudyPhase, StudyPlanMetadata, StudyPlanScheduleItem } from '@/lib/api';
import { Award, BookOpen, RotateCcw, Target, Timer } from 'lucide-react';

export const PHASE_META: Record<
  StudyPhase,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
    barClass: string;
    ringStroke: string;
    dotClass: string;
  }
> = {
  learn: {
    label: 'Concept Mastery',
    shortLabel: 'Learn',
    icon: BookOpen,
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    barClass: 'bg-emerald-500',
    ringStroke: '#10b981',
    dotClass: 'bg-emerald-500',
  },
  practice: {
    label: 'Applied Drills',
    shortLabel: 'Practice',
    icon: Target,
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    barClass: 'bg-sky-500',
    ringStroke: '#0ea5e9',
    dotClass: 'bg-sky-500',
  },
  revision: {
    label: 'Spaced Revision',
    shortLabel: 'Revision',
    icon: RotateCcw,
    badgeClass:
      'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
    barClass: 'bg-violet-500',
    ringStroke: '#8b5cf6',
    dotClass: 'bg-violet-500',
  },
  mock_exam: {
    label: 'Timed Mock Test',
    shortLabel: 'Mock Exam',
    icon: Timer,
    badgeClass:
      'bg-amber-500/14 text-amber-700 dark:text-amber-300 border-amber-500/30',
    barClass: 'bg-amber-500',
    ringStroke: '#f59e0b',
    dotClass: 'bg-amber-500',
  },
  final_review: {
    label: 'Exam Readiness',
    shortLabel: 'Final Prep',
    icon: Award,
    badgeClass:
      'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    barClass: 'bg-rose-500',
    ringStroke: '#f43f5e',
    dotClass: 'bg-rose-500',
  },
};

export function resolveNodePhase(
  item: StudyPlanScheduleItem,
  idx: number,
  total: number
): StudyPhase {
  if (item.phase && PHASE_META[item.phase]) return item.phase;
  const text = `${item.period} ${item.topic} ${item.milestoneTag || ''}`.toLowerCase();
  if (text.includes('mock') || text.includes('timed exam') || text.includes('test #')) {
    return 'mock_exam';
  }
  if (text.includes('final') || text.includes('taper')) return 'final_review';
  if (text.includes('revision') || text.includes('spaced') || text.includes('recall')) {
    return 'revision';
  }
  if (text.includes('practice') || text.includes('drill') || text.includes('remediat')) {
    return 'practice';
  }
  if (idx === total - 1 && total >= 4) return 'final_review';
  return 'learn';
}

export type StageFlowStatus = 'completed' | 'in_progress' | 'active_next' | 'upcoming';

export interface AnalyzedStageMetric {
  id: string;
  idx: number;
  phase: StudyPhase;
  totalTasks: number;
  doneTasks: number;
  pct: number;
  isDone: boolean;
  isPartial: boolean;
  status: StageFlowStatus;
}

export interface StudyScheduleAnalysis {
  stages: AnalyzedStageMetric[];
  currentStageIdx: number;
  allCompleted: boolean;
  totalTasks: number;
  completedTasks: number;
  overallPct: number;
  totalHours: number;
  completedHours: number;
  mockCount: number;
  revisionCount: number;
  phaseHours: Record<StudyPhase, number>;
}

/**
 * Shared real-time analyzer driving the Study Roadway, Interactive Flowchart, and KPI telemetry.
 */
export function analyzeStudySchedule(
  schedule: StudyPlanScheduleItem[],
  metadata?: StudyPlanMetadata
): StudyScheduleAnalysis {
  const phaseHours: Record<StudyPhase, number> = {
    learn: 0,
    practice: 0,
    revision: 0,
    mock_exam: 0,
    final_review: 0,
  };

  let totalTasks = 0;
  let completedTasks = 0;
  let totalHours = 0;
  let completedHoursEquivalent = 0;
  let inferredMocks = 0;
  let inferredRevisions = 0;

  const baseStages = schedule.map((item, idx) => {
    const taskCount = item.tasks.length;
    const doneTasks = item.tasks.filter((_, tIdx) =>
      Boolean(item.completedTasks?.[tIdx])
    ).length;
    const pct = taskCount > 0 ? Math.round((doneTasks / taskCount) * 100) : 0;
    const isDone = taskCount > 0 && doneTasks === taskCount;
    const isPartial = doneTasks > 0 && doneTasks < taskCount;
    const phase = resolveNodePhase(item, idx, schedule.length);
    const id = item.id || `stage_${idx + 1}`;
    const hrs = item.estimatedHours || 0;

    totalTasks += taskCount;
    completedTasks += doneTasks;
    totalHours += hrs;
    if (taskCount > 0) {
      completedHoursEquivalent += hrs * (doneTasks / taskCount);
    }

    phaseHours[phase] = Number((phaseHours[phase] + hrs).toFixed(1));
    if (phase === 'mock_exam') inferredMocks += 1;
    if (phase === 'revision') inferredRevisions += 1;

    return {
      id,
      idx,
      phase,
      totalTasks: taskCount,
      doneTasks,
      pct,
      isDone,
      isPartial,
    };
  });

  const inProgressIdx = baseStages.findIndex((s) => s.isPartial);
  const firstPendingIdx = baseStages.findIndex((s) => !s.isDone);
  const currentStageIdx =
    inProgressIdx >= 0
      ? inProgressIdx
      : firstPendingIdx >= 0
        ? firstPendingIdx
        : Math.max(0, baseStages.length - 1);

  const stages: AnalyzedStageMetric[] = baseStages.map((s) => {
    let status: StageFlowStatus = 'upcoming';
    if (s.isDone) status = 'completed';
    else if (s.isPartial) status = 'in_progress';
    else if (s.idx === firstPendingIdx) status = 'active_next';
    return { ...s, status };
  });

  const overallPct =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const allCompleted = stages.length > 0 && stages.every((s) => s.isDone);

  return {
    stages,
    currentStageIdx,
    allCompleted,
    totalTasks,
    completedTasks,
    overallPct,
    totalHours: Number(totalHours.toFixed(1)),
    completedHours: Number(completedHoursEquivalent.toFixed(1)),
    mockCount: metadata?.mockExamsPlanned ?? inferredMocks,
    revisionCount: metadata?.revisionCyclesPlanned ?? inferredRevisions,
    phaseHours,
  };
}
