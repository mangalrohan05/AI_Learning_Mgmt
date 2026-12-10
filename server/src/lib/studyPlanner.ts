export type StudyPhase =
  | 'learn'
  | 'practice'
  | 'revision'
  | 'mock_exam'
  | 'final_review';

export type HorizonProfile = 'SPRINT' | 'BALANCED' | 'EXTENDED_MASTERY';

export type PacePreference = 'adaptive' | 'revision_heavy' | 'exam_focused';

export interface PlanningContextMetrics {
  courseTitle: string;
  materialTopics: {
    name: string;
    summarySnippet?: string;
    chunksCount?: number;
  }[];
  lessonUnits: {
    title: string;
    moduleTitle: string;
    estimatedMinutes: number;
    completed: boolean;
  }[];
  weakTopics: string[];
  assignmentGaps: string[];
  averageQuizScore: number | null;
}

export interface PlannedSlotBlueprint {
  id: string;
  period: string;
  phase: StudyPhase;
  targetHours: number;
  milestoneTag?: string;
  suggestedFocus: string;
  dependsOn: string[];
}

export interface AlgorithmicStudyBlueprint {
  horizonProfile: HorizonProfile;
  pacePreference: PacePreference;
  daysRemaining: number;
  totalWeeks: number;
  hoursPerWeek: number;
  totalAvailableHours: number;
  coreWorkloadHours: number;
  slackRatio: number;
  mockExamsPlanned: number;
  revisionCyclesPlanned: number;
  phaseHourBudget: Record<StudyPhase, number>;
  slots: PlannedSlotBlueprint[];
  strategyRationale: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function roundHalf(n: number): number {
  return Math.max(0.5, Math.round(n * 2) / 2);
}

/**
 * Estimates remaining core study hours from curriculum lessons, indexed materials,
 * and identified quiz/assignment weak areas.
 */
export function estimateCoreWorkloadHours(ctx: PlanningContextMetrics): number {
  const remainingLessons = ctx.lessonUnits.filter((u) => !u.completed);
  const lessonHours = remainingLessons.reduce(
    (sum, u) => sum + Math.max(15, u.estimatedMinutes || 20) / 60,
    0
  );

  const materialHours = ctx.materialTopics.reduce((sum, m) => {
    const chunkFactor = (m.chunksCount || 6) * 0.22;
    return sum + clamp(chunkFactor, 1.2, 5.5);
  }, 0);

  let baseHours: number;
  if (remainingLessons.length > 0 && materialHours > 0) {
    baseHours = Math.max(lessonHours * 1.15, materialHours * 0.85) + Math.min(materialHours * 0.25, 3);
  } else if (remainingLessons.length > 0) {
    baseHours = lessonHours * 1.25;
  } else if (materialHours > 0) {
    baseHours = materialHours;
  } else {
    baseHours = 6;
  }

  const remediationBoost = Math.min(
    4.5,
    (ctx.weakTopics.length + ctx.assignmentGaps.length) * 0.65
  );

  return roundHalf(clamp(baseHours + remediationBoost, 3, 120));
}

/**
 * Computes pedagogical phase distribution, spaced-repetition intervals, and
 * mock-exam checkpoints calibrated to the user's exam date vs course size.
 */
export function buildAlgorithmicBlueprint(
  ctx: PlanningContextMetrics,
  options: {
    hoursPerWeek: number;
    examDate?: string;
    spanDays?: number;
    pacePreference?: PacePreference;
    nowMs?: number;
    evaluationContext?: {
      assignmentTitle: string;
      score: number;
      weakTopics: string[];
      goodTopics: string[];
    };
  }
): AlgorithmicStudyBlueprint {
  const hoursPerWeek = clamp(Number(options.hoursPerWeek) || 6, 1, 60);
  const pacePreference: PacePreference = options.pacePreference || 'adaptive';
  const coreWorkloadHours = estimateCoreWorkloadHours(ctx);
  const nowMs = options.nowMs ?? Date.now();

  let daysRemaining = 28;
  let hasExplicitDeadline = false;

  if (typeof options.spanDays === 'number' && Number.isFinite(options.spanDays) && options.spanDays >= 2) {
    daysRemaining = clamp(Math.round(options.spanDays), 2, 365);
    hasExplicitDeadline = true;
  } else if (options.examDate) {
    const parsed = new Date(`${options.examDate.trim()}T23:59:59Z`).getTime();
    if (Number.isFinite(parsed)) {
      hasExplicitDeadline = true;
      const diffDays = Math.ceil((parsed - nowMs) / (1000 * 60 * 60 * 24));
      daysRemaining = clamp(diffDays, 2, 365);
    }
  }

  if (!hasExplicitDeadline) {
    // Self-paced horizon gives comfortable coverage + revision + mock test
    const recommendedWeeks = clamp(Math.ceil((coreWorkloadHours * 1.55) / hoursPerWeek), 3, 10);
    daysRemaining = recommendedWeeks * 7;
  }

  const totalWeeks = Math.max(1, Number((daysRemaining / 7).toFixed(1)));
  const totalAvailableHours = roundHalf((daysRemaining / 7) * hoursPerWeek);
  const slackRatio = Number((totalAvailableHours / Math.max(2, coreWorkloadHours)).toFixed(2));

  let horizonProfile: HorizonProfile;
  if (daysRemaining <= 10 || slackRatio < 1.1) {
    horizonProfile = 'SPRINT';
  } else if (slackRatio >= 1.75 || daysRemaining >= 35) {
    horizonProfile = 'EXTENDED_MASTERY';
  } else {
    horizonProfile = 'BALANCED';
  }

  // Base phase ratios tuned to horizon profile
  const ratios: Record<StudyPhase, number> =
    horizonProfile === 'SPRINT'
      ? { learn: 0.42, practice: 0.2, revision: 0.18, mock_exam: 0.12, final_review: 0.08 }
      : horizonProfile === 'EXTENDED_MASTERY'
        ? { learn: 0.34, practice: 0.18, revision: 0.26, mock_exam: 0.16, final_review: 0.06 }
        : { learn: 0.48, practice: 0.2, revision: 0.18, mock_exam: 0.09, final_review: 0.05 };

  if (pacePreference === 'revision_heavy') {
    ratios.revision += 0.08;
    ratios.learn = Math.max(0.24, ratios.learn - 0.05);
    ratios.practice = Math.max(0.14, ratios.practice - 0.03);
  } else if (pacePreference === 'exam_focused') {
    ratios.mock_exam += 0.08;
    ratios.learn = Math.max(0.24, ratios.learn - 0.05);
    ratios.revision = Math.max(0.14, ratios.revision - 0.03);
  }

  const phaseHourBudget: Record<StudyPhase, number> = {
    learn: roundHalf(totalAvailableHours * ratios.learn),
    practice: roundHalf(totalAvailableHours * ratios.practice),
    revision: roundHalf(totalAvailableHours * ratios.revision),
    mock_exam: roundHalf(totalAvailableHours * ratios.mock_exam),
    final_review: roundHalf(totalAvailableHours * ratios.final_review),
  };

  const slots = allocateScheduleSlots(
    horizonProfile,
    daysRemaining,
    totalAvailableHours,
    phaseHourBudget,
    ctx
  );

  const mockExamsPlanned = slots.filter((s) => s.phase === 'mock_exam').length;
  const revisionCyclesPlanned = slots.filter((s) => s.phase === 'revision').length;

  const strategyRationale = options.evaluationContext
    ? `Recalibrated ${Math.round(daysRemaining)}-day remediation plan after "${options.evaluationContext.assignmentTitle}" (${options.evaluationContext.score}/10): shifts focus heavily toward weak gaps (${options.evaluationContext.weakTopics.slice(0, 3).join(', ') || 'targeted errors'}) while condensing strengths (${options.evaluationContext.goodTopics.slice(0, 2).join(', ') || 'mastered topics'}).`
    : horizonProfile === 'EXTENDED_MASTERY'
      ? `Your ${Math.round(daysRemaining)}-day window (~${totalAvailableHours}h) exceeds core study (~${coreWorkloadHours}h) by ${slackRatio}x, so the plan builds ${revisionCyclesPlanned} spaced-repetition cycles and ${mockExamsPlanned} timed mock exams instead of stretching topics thin.`
      : horizonProfile === 'SPRINT'
        ? `Tight ${Math.round(daysRemaining)}-day sprint (~${totalAvailableHours}h for ~${coreWorkloadHours}h core): prioritizes high-yield concepts first, weak-area triage, and a rapid timed mock simulation.`
        : `Balanced ${Math.round(daysRemaining)}-day roadmap (~${totalAvailableHours}h vs ~${coreWorkloadHours}h core): pairs steady topic mastery with targeted practice drills, spaced recall, and pre-exam mock calibration.`;

  return {
    horizonProfile,
    pacePreference,
    daysRemaining,
    totalWeeks,
    hoursPerWeek,
    totalAvailableHours,
    coreWorkloadHours,
    slackRatio,
    mockExamsPlanned,
    revisionCyclesPlanned,
    phaseHourBudget,
    slots,
    strategyRationale,
  };
}

function makePeriodLabel(
  horizonProfile: HorizonProfile,
  daysRemaining: number,
  index: number,
  total: number
): string {
  if (horizonProfile === 'SPRINT' || daysRemaining <= 14) {
    const startDay = Math.floor((index / total) * daysRemaining) + 1;
    const endDay = Math.max(
      startDay,
      Math.floor(((index + 1) / total) * daysRemaining)
    );
    if (index === total - 1) return daysRemaining <= 3 ? `Final Hours` : `Day ${daysRemaining} (Final Check)`;
    return startDay === endDay ? `Day ${startDay}` : `Days ${startDay}–${endDay}`;
  }

  const totalWeeksCount = Math.max(2, Math.round(daysRemaining / 7));
  const startWeek = Math.min(totalWeeksCount, Math.floor((index / total) * totalWeeksCount) + 1);
  const endWeek = Math.min(
    totalWeeksCount,
    Math.max(startWeek, Math.floor(((index + 1) / total) * totalWeeksCount))
  );
  if (index === total - 1) return `Final Prep (Week ${totalWeeksCount})`;
  return startWeek === endWeek ? `Week ${startWeek}` : `Weeks ${startWeek}–${endWeek}`;
}

function allocateScheduleSlots(
  horizonProfile: HorizonProfile,
  daysRemaining: number,
  totalAvailableHours: number,
  budget: Record<StudyPhase, number>,
  ctx: PlanningContextMetrics
): PlannedSlotBlueprint[] {
  const materialNames = ctx.materialTopics.map((m) => m.name);
  const lessonNames = ctx.lessonUnits.filter((u) => !u.completed).map((u) => u.title);
  const topicPool = lessonNames.length > 0 ? lessonNames : materialNames;
  const firstBatchTopics = topicPool.slice(0, 3).join(', ') || ctx.courseTitle || 'Core foundations';
  const secondBatchTopics =
    topicPool.slice(3, 6).join(', ') || topicPool.slice(0, 2).join(', ') || 'Advanced modules';
  const weakHint =
    ctx.weakTopics.length > 0
      ? ctx.weakTopics.slice(0, 2).join('; ')
      : ctx.assignmentGaps[0] || 'challenging problems';

  type TemplateStep = {
    phase: StudyPhase;
    tag?: string;
    focus: string;
    ratio: number;
  };

  let template: TemplateStep[];

  if (horizonProfile === 'SPRINT') {
    template = [
      {
        phase: 'learn',
        tag: 'Pareto Core',
        focus: `High-yield sweep of essentials (${firstBatchTopics})`,
        ratio: 0.42,
      },
      {
        phase: 'practice',
        tag: 'Weak-Spot Triage',
        focus: `Rapid problem drills and repair on ${weakHint}`,
        ratio: 0.22,
      },
      {
        phase: 'mock_exam',
        tag: 'Timed Mock',
        focus: 'Timed full mock test under real exam pacing + error log',
        ratio: 0.18,
      },
      {
        phase: 'revision',
        tag: 'Active Recall',
        focus: 'Mistake notebook sweep and spaced self-testing',
        ratio: 0.1,
      },
      {
        phase: 'final_review',
        tag: 'Final Check',
        focus: 'High-yield formula/summary scan + rest before deadline',
        ratio: 0.08,
      },
    ];
  } else if (horizonProfile === 'EXTENDED_MASTERY') {
    template = [
      {
        phase: 'learn',
        tag: 'Foundation Phase',
        focus: `Master early core concepts (${firstBatchTopics})`,
        ratio: 0.18,
      },
      {
        phase: 'learn',
        tag: 'Core Completion',
        focus: `Complete remaining syllabus modules (${secondBatchTopics})`,
        ratio: 0.16,
      },
      {
        phase: 'revision',
        tag: 'Spaced Cycle #1',
        focus: '7-day active recall sweep & summary condenses without peeking at notes',
        ratio: 0.1,
      },
      {
        phase: 'practice',
        tag: 'Applied Drills',
        focus: `Worked problems & remediation on ${weakHint}`,
        ratio: 0.11,
      },
      {
        phase: 'mock_exam',
        tag: 'Diagnostic Mock #1',
        focus: 'First timed benchmark exam to measure speed and reveal blind spots',
        ratio: 0.08,
      },
      {
        phase: 'revision',
        tag: 'Spaced Cycle #2',
        focus: '14-day interleaved recall combining older and newer units',
        ratio: 0.1,
      },
      {
        phase: 'practice',
        tag: 'Deep Remediation',
        focus: 'Convert Diagnostic Mock #1 error log into targeted drill sets',
        ratio: 0.08,
      },
      {
        phase: 'mock_exam',
        tag: 'Mastery Mock #2',
        focus: 'Full hard-mode simulated paper under strict exam conditions',
        ratio: 0.08,
      },
      {
        phase: 'revision',
        tag: 'Spaced Cycle #3',
        focus: 'Final cumulative active-recall pass & edge-case checklist',
        ratio: 0.05,
      },
      {
        phase: 'final_review',
        tag: 'Pre-Exam Taper',
        focus: 'Light cheat-sheet polish, sleep hygiene, zero new heavy cramming',
        ratio: 0.06,
      },
    ];
  } else {
    template = [
      {
        phase: 'learn',
        tag: 'Foundations',
        focus: `Core concept coverage (${firstBatchTopics})`,
        ratio: 0.25,
      },
      {
        phase: 'learn',
        tag: 'Core Depth',
        focus: `Complete syllabus modules (${secondBatchTopics})`,
        ratio: 0.22,
      },
      {
        phase: 'practice',
        tag: 'Guided Drills',
        focus: `Targeted practice & remediation (${weakHint})`,
        ratio: 0.18,
      },
      {
        phase: 'revision',
        tag: 'Spaced Recall',
        focus: 'Cumulative active-recall review across all chapters',
        ratio: 0.16,
      },
      {
        phase: 'mock_exam',
        tag: 'Mock Exam',
        focus: 'Timed mock assessment + post-test error breakdown',
        ratio: 0.12,
      },
      {
        phase: 'final_review',
        tag: 'Final Polish',
        focus: 'Light key-concept review and readiness check',
        ratio: 0.07,
      },
    ];
  }

  const slots: PlannedSlotBlueprint[] = template.map((step, idx) => {
    const id = `stage_${idx + 1}`;
    const prevId = idx > 0 ? `stage_${idx}` : null;
    // Create meaningful DAG links: diagnostic mocks and final review tie back to prior practice/revision
    const dependsOn: string[] = prevId ? [prevId] : [];
    if (horizonProfile === 'EXTENDED_MASTERY' && step.phase === 'mock_exam' && idx >= 3) {
      dependsOn.unshift(`stage_${idx - 1}`);
    }
    const targetHours = roundHalf(
      step.ratio * totalAvailableHours || budget[step.phase] / 2
    );

    return {
      id,
      period: makePeriodLabel(horizonProfile, daysRemaining, idx, template.length),
      phase: step.phase,
      targetHours,
      milestoneTag: step.tag,
      suggestedFocus: step.focus,
      dependsOn: Array.from(new Set(dependsOn)),
    };
  });

  return slots;
}

export interface NormalizedScheduleItem {
  id: string;
  period: string;
  phase: StudyPhase;
  topic: string;
  focusSummary?: string;
  milestoneTag?: string;
  tasks: string[];
  completedTasks: boolean[];
  estimatedHours: number;
  dependsOn: string[];
}

export interface NormalizedStudyPlanPayload {
  title: string;
  overview: string;
  weeklySchedule: NormalizedScheduleItem[];
  tips: string[];
  metadata?: {
    horizonProfile: HorizonProfile;
    pacePreference: PacePreference;
    daysRemaining: number;
    totalAvailableHours: number;
    coreWorkloadHours: number;
    mockExamsPlanned: number;
    revisionCyclesPlanned: number;
    strategyRationale: string;
    phaseHourBudget: Record<StudyPhase, number>;
  };
}

const VALID_PHASES = new Set<StudyPhase>([
  'learn',
  'practice',
  'revision',
  'mock_exam',
  'final_review',
]);

export function inferPhaseFromText(label: string, idx: number, total: number): StudyPhase {
  const lower = label.toLowerCase();
  if (lower.includes('mock') || lower.includes('timed exam') || lower.includes('simulation')) {
    return 'mock_exam';
  }
  if (lower.includes('final') || lower.includes('taper') || lower.includes('exam readiness')) {
    return 'final_review';
  }
  if (
    lower.includes('revision') ||
    lower.includes('spaced') ||
    lower.includes('recall') ||
    lower.includes('recap')
  ) {
    return 'revision';
  }
  if (
    lower.includes('practice') ||
    lower.includes('drill') ||
    lower.includes('remediat') ||
    lower.includes('weak')
  ) {
    return 'practice';
  }
  if (idx === total - 1 && total >= 4) return 'final_review';
  return 'learn';
}

/**
 * Merges Gemini's generated schedule with algorithmic stage metadata and initializes
 * consistent task completion booleans and flowchart DAG dependencies.
 */
export function normalizeGeneratedStudyPlan(
  raw: {
    title: string;
    overview: string;
    weeklySchedule: {
      id?: string;
      period: string;
      phase?: string;
      topic: string;
      focusSummary?: string;
      milestoneTag?: string;
      tasks: string[];
      completedTasks?: boolean[];
      estimatedHours: number;
      dependsOn?: string[];
    }[];
    tips: string[];
  },
  blueprint: AlgorithmicStudyBlueprint
): NormalizedStudyPlanPayload {
  const items = raw.weeklySchedule || [];
  const total = items.length;

  const normalizedSchedule: NormalizedScheduleItem[] = items.map((item, idx) => {
    const slot = blueprint.slots[idx];
    const id = item.id?.trim() || slot?.id || `stage_${idx + 1}`;
    const candidatePhase = item.phase as StudyPhase | undefined;
    const phase: StudyPhase =
      candidatePhase && VALID_PHASES.has(candidatePhase)
        ? candidatePhase
        : slot?.phase || inferPhaseFromText(`${item.period} ${item.topic}`, idx, total);

    const tasks =
      Array.isArray(item.tasks) && item.tasks.length > 0
        ? item.tasks.slice(0, 6)
        : [slot?.suggestedFocus || `Study ${item.topic}`];

    const completedTasks = tasks.map((_, tIdx) => Boolean(item.completedTasks?.[tIdx]));
    const dependsOn =
      Array.isArray(item.dependsOn) && item.dependsOn.length > 0
        ? item.dependsOn
        : idx > 0
          ? [`stage_${idx}`]
          : [];

    return {
      id,
      period: item.period || slot?.period || `Stage ${idx + 1}`,
      phase,
      topic: item.topic,
      focusSummary: item.focusSummary || slot?.suggestedFocus,
      milestoneTag: item.milestoneTag || slot?.milestoneTag,
      tasks,
      completedTasks,
      estimatedHours:
        typeof item.estimatedHours === 'number' && item.estimatedHours > 0
          ? roundHalf(item.estimatedHours)
          : slot?.targetHours || blueprint.hoursPerWeek,
      dependsOn,
    };
  });

  const phaseHourBudget: Record<StudyPhase, number> = {
    learn: 0,
    practice: 0,
    revision: 0,
    mock_exam: 0,
    final_review: 0,
  };
  for (const s of normalizedSchedule) {
    phaseHourBudget[s.phase] = roundHalf((phaseHourBudget[s.phase] || 0) + s.estimatedHours);
  }

  return {
    title: raw.title,
    overview: raw.overview,
    weeklySchedule: normalizedSchedule,
    tips: raw.tips || [],
    metadata: {
      horizonProfile: blueprint.horizonProfile,
      pacePreference: blueprint.pacePreference,
      daysRemaining: blueprint.daysRemaining,
      totalAvailableHours: blueprint.totalAvailableHours,
      coreWorkloadHours: blueprint.coreWorkloadHours,
      mockExamsPlanned: normalizedSchedule.filter((s) => s.phase === 'mock_exam').length,
      revisionCyclesPlanned: normalizedSchedule.filter((s) => s.phase === 'revision').length,
      strategyRationale: blueprint.strategyRationale,
      phaseHourBudget,
    },
  };
}
