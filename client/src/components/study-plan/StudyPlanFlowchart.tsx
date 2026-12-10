'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { StudyPhase, StudyPlanScheduleItem } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  RotateCcw,
  Target,
  Timer,
} from 'lucide-react';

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

type NodeStatus = 'completed' | 'in_progress' | 'active_next' | 'upcoming';

interface ComputedEdge {
  key: string;
  d: string;
  state: 'completed' | 'active' | 'upcoming';
  isCrossLink: boolean;
  fromIdx: number;
  toIdx: number;
}

interface StudyPlanFlowchartProps {
  schedule: StudyPlanScheduleItem[];
  onToggleTask: (scheduleIndex: number, taskIndex: number, completed: boolean) => void;
}

export function StudyPlanFlowchart({
  schedule,
  onToggleTask,
}: StudyPlanFlowchartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [edges, setEdges] = useState<ComputedEdge[]>([]);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  // Derive real-time completion stats & frontier status for every stage node
  const nodeStates = useMemo(() => {
    const rawStats = schedule.map((item, idx) => {
      const totalTasks = item.tasks.length;
      const doneTasks = item.tasks.filter((_, tIdx) =>
        Boolean(item.completedTasks?.[tIdx])
      ).length;
      const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
      const isDone = totalTasks > 0 && doneTasks === totalTasks;
      const isPartial = doneTasks > 0 && doneTasks < totalTasks;
      const id = item.id || `stage_${idx + 1}`;
      const phase = resolveNodePhase(item, idx, schedule.length);
      return {
        id,
        idx,
        phase,
        totalTasks,
        doneTasks,
        pct,
        isDone,
        isPartial,
      };
    });

    const firstPendingIdx = rawStats.findIndex((s) => !s.isDone);

    return rawStats.map((s) => {
      let status: NodeStatus = 'upcoming';
      if (s.isDone) status = 'completed';
      else if (s.isPartial) status = 'in_progress';
      else if (s.idx === firstPendingIdx) status = 'active_next';
      return { ...s, status };
    });
  }, [schedule]);

  // Keep selected stage anchored sensibly if schedule length shrinks after regeneration
  useEffect(() => {
    const active = nodeStates.findIndex(
      (n) => n.status === 'in_progress' || n.status === 'active_next'
    );
    if (selectedIdx >= schedule.length) {
      setSelectedIdx(active >= 0 ? active : 0);
    }
  }, [schedule.length, nodeStates, selectedIdx]);

  // Measure node geometry inside the grid and build clean curved SVG DAG connectors
  const computeConnectors = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const cRect = container.getBoundingClientRect();
    if (cRect.width === 0 || cRect.height === 0) return;

    const nextEdges: ComputedEdge[] = [];
    const seenPairs = new Set<string>();

    const buildEdge = (fromIdx: number, toIdx: number, isCrossLink: boolean) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= schedule.length || toIdx >= schedule.length) {
        return;
      }
      const pairKey = `${fromIdx}->${toIdx}`;
      if (seenPairs.has(pairKey)) return;
      seenPairs.add(pairKey);

      const fromId = nodeStates[fromIdx]!.id;
      const toId = nodeStates[toIdx]!.id;
      const fromEl = nodeRefs.current[fromId];
      const toEl = nodeRefs.current[toId];
      if (!fromEl || !toEl) return;

      const f = fromEl.getBoundingClientRect();
      const t = toEl.getBoundingClientRect();

      const fLeft = f.left - cRect.left;
      const fRight = f.right - cRect.left;
      const fTop = f.top - cRect.top;
      const fBottom = f.bottom - cRect.top;
      const fCx = fLeft + f.width / 2;
      const fCy = fTop + f.height / 2;

      const tLeft = t.left - cRect.left;
      const tRight = t.right - cRect.left;
      const tTop = t.top - cRect.top;
      const tBottom = t.bottom - cRect.top;
      const tCx = tLeft + t.width / 2;
      const tCy = tTop + t.height / 2;

      let d = '';
      const sameRow = Math.abs(fCy - tCy) < 40;

      if (sameRow && fCx < tCx) {
        // Horizontal flow from right-center of source to left-center of target
        const x1 = fRight + 2;
        const y1 = fCy;
        const x2 = tLeft - 4;
        const y2 = tCy;
        const ctrl = Math.max(24, Math.abs(x2 - x1) * 0.45);
        d = `M ${x1} ${y1} C ${x1 + ctrl} ${y1}, ${x2 - ctrl} ${y2}, ${x2} ${y2}`;
      } else if (sameRow && fCx > tCx) {
        // Arc neatly above row if jumping right-to-left on same row
        const lift = 28;
        d = `M ${fCx} ${fTop - 2} C ${fCx} ${fTop - lift}, ${tCx} ${tTop - lift}, ${tCx} ${tTop - 4}`;
      } else if (fBottom <= tTop + 12) {
        // Vertical / row-wrap S-curve from bottom-center of source to top-center of target
        const x1 = fCx;
        const y1 = fBottom + 2;
        const x2 = tCx;
        const y2 = tTop - 4;
        const midY = y1 + (y2 - y1) * 0.5;
        d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
      } else {
        // Fallback smooth connection
        const x1 = fRight;
        const y1 = fBottom;
        const x2 = tLeft;
        const y2 = tTop;
        d = `M ${x1} ${y1} Q ${(x1 + x2) / 2} ${y1 + 24}, ${x2} ${y2}`;
      }

      const srcState = nodeStates[fromIdx]!.status;
      const dstState = nodeStates[toIdx]!.status;
      let edgeState: 'completed' | 'active' | 'upcoming' = 'upcoming';
      if (srcState === 'completed' && (dstState === 'completed' || dstState === 'in_progress' || dstState === 'active_next')) {
        edgeState = dstState === 'completed' ? 'completed' : 'active';
      } else if (srcState === 'in_progress' || dstState === 'in_progress' || dstState === 'active_next') {
        edgeState = 'active';
      }

      nextEdges.push({
        key: pairKey,
        d,
        state: edgeState,
        isCrossLink,
        fromIdx,
        toIdx,
      });
    };

    // Always draw primary sequential timeline backbone plus optional non-adjacent DAG dependencies
    schedule.forEach((item, idx) => {
      if (idx > 0) {
        buildEdge(idx - 1, idx, false);
      }
      if (Array.isArray(item.dependsOn)) {
        item.dependsOn.forEach((depId) => {
          const depIdx = nodeStates.findIndex((n) => n.id === depId);
          if (depIdx >= 0 && depIdx !== idx - 1 && depIdx < idx) {
            buildEdge(depIdx, idx, true);
          }
        });
      }
    });

    setSvgSize({ width: cRect.width, height: cRect.height });
    setEdges(nextEdges);
  }, [schedule, nodeStates]);

  useLayoutEffect(() => {
    computeConnectors();
    const container = containerRef.current;
    if (!container) return;

    const ro = new ResizeObserver(() => {
      window.requestAnimationFrame(computeConnectors);
    });
    ro.observe(container);
    window.addEventListener('resize', computeConnectors);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeConnectors);
    };
  }, [computeConnectors]);

  const selectedStage = schedule[selectedIdx];
  const selectedMeta = nodeStates[selectedIdx];

  return (
    <div className="space-y-5">
      {/* Phase Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 font-medium text-muted-foreground mr-1">
            <Layers className="h-3.5 w-3.5 text-primary" />
            Real-Time Flow:
          </span>
          {(Object.keys(PHASE_META) as StudyPhase[]).map((pKey) => {
            const meta = PHASE_META[pKey];
            return (
              <span
                key={pKey}
                className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/70 px-2.5 py-0.5 text-[11px] font-medium"
              >
                <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                {meta.shortLabel}
              </span>
            );
          })}
        </div>
        <span className="text-[11px] text-muted-foreground">
          Click any node to inspect &amp; check off tasks
        </span>
      </div>

      {/* Flowchart Canvas with Dynamic SVG Edges */}
      <div
        ref={containerRef}
        aria-label="Real-time study plan flowchart"
        className="relative rounded-2xl border border-border/80 bg-muted/20 bg-grid-pattern p-5 sm:p-7 overflow-hidden"
      >
        {/* Dynamic SVG Curved Flow Connector Layer */}
        {svgSize.width > 0 && svgSize.height > 0 && (
          <svg
            width={svgSize.width}
            height={svgSize.height}
            viewBox={`0 0 ${svgSize.width} ${svgSize.height}`}
            className="pointer-events-none absolute inset-0 z-0"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="flow-completed-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#14b8a6" />
              </linearGradient>
              <linearGradient id="flow-active-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
              <marker
                id="arrow-completed"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#14b8a6" />
              </marker>
              <marker
                id="arrow-active"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#f59e0b" />
              </marker>
              <marker
                id="arrow-upcoming"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 2 L 8 5 L 0 8 z" fill="currentColor" className="text-border" />
              </marker>
            </defs>

            {edges.map((edge) => {
              const isHighlighted =
                edge.fromIdx === selectedIdx || edge.toIdx === selectedIdx;

              if (edge.state === 'completed') {
                return (
                  <g key={edge.key}>
                    <path
                      d={edge.d}
                      fill="none"
                      stroke="url(#flow-completed-grad)"
                      strokeWidth={isHighlighted ? 3 : 2.25}
                      strokeOpacity={edge.isCrossLink ? 0.55 : 0.9}
                      markerEnd="url(#arrow-completed)"
                      className="transition-all duration-500"
                    />
                    <path
                      d={edge.d}
                      fill="none"
                      stroke="#6ee7b7"
                      strokeWidth={2}
                      strokeDasharray="6 10"
                      strokeOpacity={0.8}
                      className="animate-flow-stream"
                    />
                  </g>
                );
              }

              if (edge.state === 'active') {
                return (
                  <g key={edge.key}>
                    <path
                      d={edge.d}
                      fill="none"
                      stroke="url(#flow-active-grad)"
                      strokeWidth={isHighlighted ? 2.75 : 2.25}
                      strokeDasharray={edge.isCrossLink ? '4 5' : '9 7'}
                      strokeOpacity={edge.isCrossLink ? 0.6 : 0.95}
                      markerEnd="url(#arrow-active)"
                      className="animate-flow-stream"
                    />
                  </g>
                );
              }

              return (
                <path
                  key={edge.key}
                  d={edge.d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={isHighlighted ? 2 : 1.5}
                  strokeDasharray="4 6"
                  strokeOpacity={edge.isCrossLink ? 0.28 : 0.55}
                  markerEnd="url(#arrow-upcoming)"
                  className="text-muted-foreground/45 transition-all duration-300"
                />
              );
            })}
          </svg>
        )}

        {/* Responsive Stage Node Grid */}
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-9">
          {schedule.map((item, idx) => {
            const state = nodeStates[idx]!;
            const phaseMeta = PHASE_META[state.phase];
            const PhaseIcon = phaseMeta.icon;
            const isSelected = selectedIdx === idx;
            const isDone = state.status === 'completed';
            const isLive =
              state.status === 'in_progress' || state.status === 'active_next';

            const radius = 14;
            const circumference = 2 * Math.PI * radius;
            const dashOffset =
              circumference - (state.pct / 100) * circumference;

            return (
              <button
                key={state.id}
                ref={(el) => {
                  nodeRefs.current[state.id] = el;
                }}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                data-flow-node={state.id}
                data-flow-status={state.status}
                className={`group relative text-left rounded-2xl border p-4 bg-card/95 backdrop-blur-md transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isDone
                    ? 'border-emerald-500/45 shadow-[0_8px_24px_-12px_rgba(16,185,129,0.35)] animate-milestone-pop'
                    : isLive
                      ? 'border-primary/60 animate-node-active'
                      : 'border-border/80 hover:border-primary/40 shadow-sm'
                } ${isSelected ? 'ring-2 ring-primary/45 -translate-y-0.5' : 'hover:-translate-y-0.5'}`}
              >
                {/* Top Colored Bar */}
                <span
                  className={`absolute top-0 inset-x-4 h-1 rounded-b-full transition-opacity ${phaseMeta.barClass} ${
                    isDone || isLive ? 'opacity-100' : 'opacity-45 group-hover:opacity-80'
                  }`}
                  aria-hidden="true"
                />

                {/* Stage Header Row: Phase Pill + Live Circular Gauge */}
                <div className="flex items-start justify-between gap-2 pt-1">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge
                        variant="outline"
                        className={`text-[10px] px-2 py-0.5 gap-1 ${phaseMeta.badgeClass}`}
                      >
                        <PhaseIcon className="h-2.5 w-2.5 shrink-0" />
                        <span>{item.milestoneTag || phaseMeta.shortLabel}</span>
                      </Badge>
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {item.period}
                      </span>
                    </div>

                    <h5 className="text-sm font-bold text-foreground leading-snug line-clamp-2 pt-0.5">
                      {idx + 1}. {item.topic}
                    </h5>
                  </div>

                  {/* Animated Circular Progress Gauge / Completion Check */}
                  <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                    {isDone ? (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
                        <CheckCircle2 className="h-4.5 w-4.5" />
                      </div>
                    ) : (
                      <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
                        <circle
                          cx="18"
                          cy="18"
                          r={radius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          className="text-muted/70"
                        />
                        <circle
                          cx="18"
                          cy="18"
                          r={radius}
                          fill="none"
                          stroke={phaseMeta.ringStroke}
                          strokeWidth="3"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                          className="transition-all duration-500 ease-out"
                        />
                      </svg>
                    )}
                    {!isDone && (
                      <span className="absolute text-[9px] font-bold text-foreground">
                        {state.pct}%
                      </span>
                    )}
                  </div>
                </div>

                {/* Focus Summary if present */}
                {item.focusSummary && (
                  <p className="text-[11px] text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                    {item.focusSummary}
                  </p>
                )}

                {/* Bottom Live Telemetry Row */}
                <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-border/60">
                  <div className="flex items-center gap-1">
                    {item.tasks.map((_, tIdx) => {
                      const checked = Boolean(item.completedTasks?.[tIdx]);
                      return (
                        <span
                          key={tIdx}
                          className={`h-2 w-2 rounded-full transition-colors ${
                            checked ? 'bg-emerald-500' : 'bg-muted-foreground/25'
                          }`}
                        />
                      );
                    })}
                    <span className="text-[11px] font-medium text-muted-foreground ml-1">
                      {state.doneTasks}/{state.totalTasks}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px]">
                    {state.status === 'active_next' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 text-primary px-2 py-0.5 text-[10px] font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary animate-ping" />
                        Up Next
                      </span>
                    )}
                    {state.status === 'in_progress' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-semibold">
                        In Progress
                      </span>
                    )}
                    {isDone && (
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Done
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {item.estimatedHours}h
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Stage Inspector Drawer: Direct Task Check-off Synced to Flowchart */}
      {selectedStage && selectedMeta && (
        <Card className="border-primary/30 bg-card/85 backdrop-blur-sm p-4 sm:p-5 space-y-3 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                variant="outline"
                className={`text-[11px] ${PHASE_META[selectedMeta.phase].badgeClass}`}
              >
                {PHASE_META[selectedMeta.phase].label}
              </Badge>
              <span className="text-xs font-bold text-primary">
                {selectedStage.period}
              </span>
              <h4 className="text-sm font-bold text-foreground">
                Stage {selectedIdx + 1}: {selectedStage.topic}
              </h4>
            </div>

            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>
                {selectedMeta.doneTasks}/{selectedMeta.totalTasks} tasks completed
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                ~{selectedStage.estimatedHours} hrs
              </span>
            </div>
          </div>

          {selectedStage.focusSummary && (
            <p className="text-xs text-muted-foreground leading-relaxed">
              {selectedStage.focusSummary}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
            {selectedStage.tasks.map((task, taskIdx) => {
              const checked = Boolean(selectedStage.completedTasks?.[taskIdx]);
              return (
                <label
                  key={taskIdx}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs cursor-pointer select-none transition-colors ${
                    checked
                      ? 'border-emerald-500/35 bg-emerald-500/5 text-muted-foreground line-through'
                      : 'border-border/80 bg-background/70 hover:border-primary/40 text-foreground/90'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      onToggleTask(selectedIdx, taskIdx, e.target.checked)
                    }
                    className="mt-0.5 accent-emerald-600"
                  />
                  <span className="leading-relaxed">{task}</span>
                </label>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
