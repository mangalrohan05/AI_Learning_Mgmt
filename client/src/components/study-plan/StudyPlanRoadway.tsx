'use client';

import React, { useMemo, useState } from 'react';
import type { StudyPlanScheduleItem } from '@/lib/api';
import { PHASE_META, resolveNodePhase } from '@/components/study-plan/StudyPlanFlowchart';
import { Badge } from '@/components/ui/badge';
import { Check, Clock, Flag, MapPin, Sparkles } from 'lucide-react';

interface StudyPlanRoadwayProps {
  schedule: StudyPlanScheduleItem[];
  onToggleTask: (scheduleIndex: number, taskIndex: number, completed: boolean) => void;
}

const VIEW_W = 900;
const ROW_H = 152;
const TOP_PAD = 82;
const BOTTOM_PAD = 72;
const COL_XS = [155, 450, 745] as const;

interface RoadPoint {
  idx: number;
  x: number;
  y: number;
  row: number;
  col: number; // visual col 0..2
  xPct: number;
  yPct: number;
}

function ScholarWalkerSvg() {
  return (
    <svg
      viewBox="0 0 48 56"
      fill="none"
      className="w-10 h-12 sm:w-11 sm:h-[52px] drop-shadow-[0_6px_10px_rgba(0,0,0,0.28)]"
      aria-hidden="true"
    >
      {/* Backpack */}
      <rect x="11" y="23" width="9" height="15" rx="4" fill="#0f766e" stroke="#042f2e" strokeWidth="1.5" />
      {/* Legs */}
      <path d="M20 40 L18 50" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
      <path d="M28 40 L31 50" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
      {/* Shoes */}
      <ellipse cx="17.5" cy="51.5" rx="3.5" ry="2" fill="#f59e0b" />
      <ellipse cx="31.5" cy="51.5" rx="3.5" ry="2" fill="#f59e0b" />
      {/* Jacket / Torso */}
      <rect x="16" y="22" width="16" height="19" rx="6" fill="#10b981" stroke="#064e3b" strokeWidth="1.6" />
      {/* Scarf accent */}
      <path d="M18 23 Q24 27 30 23" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
      {/* Arms (one raised pointing forward) */}
      <path d="M16 26 L12 34" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M32 26 L38 20" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="38.5" cy="19.5" r="2.2" fill="#fde68a" />
      {/* Head */}
      <circle cx="24" cy="14" r="7.5" fill="#fde68a" stroke="#78350f" strokeWidth="1.4" />
      {/* Hair / Cap */}
      <path d="M16.5 13 C16.5 7.5 31.5 7.5 31.5 13 C29 10 19 10 16.5 13 Z" fill="#1e293b" />
      {/* Grad cap / visor brim accent */}
      <path d="M15 8.5 L24 5 L33 8.5 L24 12 Z" fill="#065f46" stroke="#fbbf24" strokeWidth="1" />
      {/* Eyes & Smile */}
      <circle cx="21.5" cy="14.5" r="1" fill="#0f172a" />
      <circle cx="26.5" cy="14.5" r="1" fill="#0f172a" />
      <path d="M21.5 17.3 Q24 19.3 26.5 17.3" stroke="#78350f" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function StudyPlanRoadway({
  schedule,
  onToggleTask,
}: StudyPlanRoadwayProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const stageMetrics = useMemo(() => {
    const raw = schedule.map((item, idx) => {
      const total = item.tasks.length;
      const done = item.tasks.filter((_, tIdx) =>
        Boolean(item.completedTasks?.[tIdx])
      ).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const isDone = total > 0 && done === total;
      const isPartial = done > 0 && done < total;
      const phase = resolveNodePhase(item, idx, schedule.length);
      return {
        idx,
        total,
        done,
        pct,
        isDone,
        isPartial,
        phase,
      };
    });

    const inProgressIdx = raw.findIndex((s) => s.isPartial);
    const firstPendingIdx = raw.findIndex((s) => !s.isDone);
    const currentStageIdx =
      inProgressIdx >= 0
        ? inProgressIdx
        : firstPendingIdx >= 0
          ? firstPendingIdx
          : Math.max(0, raw.length - 1);
    const allCompleted = raw.length > 0 && raw.every((s) => s.isDone);

    return { items: raw, currentStageIdx, allCompleted };
  }, [schedule]);

  const layout = useMemo(() => {
    const count = Math.max(1, schedule.length);
    const rows = Math.ceil(count / 3);
    const viewH = TOP_PAD + (rows - 1) * ROW_H + BOTTOM_PAD;

    const points: RoadPoint[] = schedule.map((_, idx) => {
      const row = Math.floor(idx / 3);
      const posInRow = idx % 3;
      // Alternating serpentine zigzag: even rows L->R, odd rows R->L
      const col = row % 2 === 0 ? posInRow : 2 - posInRow;
      const x = COL_XS[col]!;
      const y = TOP_PAD + row * ROW_H;
      return {
        idx,
        x,
        y,
        row,
        col,
        xPct: (x / VIEW_W) * 100,
        yPct: (y / viewH) * 100,
      };
    });

    // Build individual road segments (start lead-in + stop i -> stop i+1 + finish spur)
    const segments: { d: string; fromIdx: number; toIdx: number; state: 'done' | 'active' | 'todo' }[] = [];

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      let d = '';
      if (a.row === b.row) {
        d = `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
      } else {
        // Right-side U-turn after even row, Left-side U-turn after odd row
        const curveX = a.col === 2 ? a.x + 108 : a.x - 108;
        d = `M ${a.x} ${a.y} C ${curveX} ${a.y}, ${curveX} ${b.y}, ${b.x} ${b.y}`;
      }

      const srcDone = stageMetrics.items[i]?.isDone;
      const isActiveEdge = !srcDone && i === stageMetrics.currentStageIdx - 1;
      const state: 'done' | 'active' | 'todo' = srcDone
        ? stageMetrics.items[i + 1]?.isDone || i + 1 === stageMetrics.currentStageIdx
          ? 'done'
          : 'active'
        : isActiveEdge
          ? 'active'
          : 'todo';

      segments.push({ d, fromIdx: i, toIdx: i + 1, state });
    }

    const firstPt = points[0]!;
    const lastPt = points[points.length - 1]!;
    const entryPath = `M ${firstPt.x - 86} ${firstPt.y} L ${firstPt.x} ${firstPt.y}`;
    const finishDir = lastPt.row % 2 === 0 ? 1 : -1;
    const finishX =
      lastPt.col === 2 && finishDir === 1
        ? lastPt.x + 74
        : lastPt.col === 0 && finishDir === -1
          ? lastPt.x - 74
          : lastPt.x + finishDir * 82;
    const exitPath = `M ${lastPt.x} ${lastPt.y} L ${finishX} ${lastPt.y}`;

    return {
      viewH,
      points,
      segments,
      entryPath,
      exitPath,
      finishX,
      finishY: lastPt.y,
    };
  }, [schedule, stageMetrics]);

  const walkerPoint =
    layout.points[stageMetrics.currentStageIdx] || layout.points[0];

  if (schedule.length === 0) return null;

  return (
    <div
      aria-label="Zigzag study roadway journey"
      className="relative rounded-2xl border border-border bg-card/85 backdrop-blur-sm p-4 sm:p-6 shadow-sm overflow-visible"
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <MapPin className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-bold text-foreground leading-tight">
              Study Journey Roadway
            </h4>
            <p className="text-[11px] text-muted-foreground">
              Hover any day/week milestone for full details — your guide moves automatically as you complete stages
            </p>
          </div>
        </div>

        <Badge
          variant="outline"
          className="text-[11px] gap-1.5 border-primary/30 bg-primary/8 text-primary"
        >
          <Sparkles className="h-3 w-3" />
          {stageMetrics.allCompleted ? (
            <span>Destination Reached!</span>
          ) : (
            <span>
              At Stage {stageMetrics.currentStageIdx + 1}:{' '}
              {schedule[stageMetrics.currentStageIdx]?.period}
            </span>
          )}
        </Badge>
      </div>

      {/* Scenic Roadway Viewport */}
      <div
        className="relative w-full rounded-xl border border-border/70 bg-gradient-to-b from-muted/35 via-background/60 to-muted/35 bg-dot-pattern overflow-visible"
        style={{ height: `${Math.max(250, Math.round(layout.viewH * 0.88))}px` }}
      >
        {/* Continuous SVG Roadbed & Animated Lane Tracking Lines */}
        <svg
          viewBox={`0 0 ${VIEW_W} ${layout.viewH}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full pointer-events-none"
          aria-hidden="true"
        >
          {/* Base roadbed shoulder shadow */}
          <path
            d={[layout.entryPath, ...layout.segments.map((s) => s.d), layout.exitPath].join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="26"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-border/70 dark:text-slate-800/90"
          />

          {/* Main Asphalt Road Surface */}
          <path
            d={[layout.entryPath, ...layout.segments.map((s) => s.d), layout.exitPath].join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="20"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-slate-300 dark:text-slate-700"
          />

          {/* Lit Emerald Entry Segment */}
          <path
            d={layout.entryPath}
            fill="none"
            stroke="#10b981"
            strokeWidth="20"
            strokeLinecap="round"
          />

          {/* Segment-by-Segment Lit Progress Roadways */}
          {layout.segments.map((seg, i) =>
            seg.state === 'done' ? (
              <path
                key={`lit-${i}`}
                d={seg.d}
                fill="none"
                stroke="#10b981"
                strokeWidth="20"
                strokeLinecap="round"
                className="transition-all duration-500"
              />
            ) : seg.state === 'active' ? (
              <path
                key={`act-${i}`}
                d={seg.d}
                fill="none"
                stroke="#14b8a6"
                strokeOpacity="0.45"
                strokeWidth="20"
                strokeLinecap="round"
              />
            ) : null
          )}

          {/* Lit Exit Spur on Full Completion */}
          {stageMetrics.allCompleted && (
            <path
              d={layout.exitPath}
              fill="none"
              stroke="#10b981"
              strokeWidth="20"
              strokeLinecap="round"
            />
          )}

          {/* Road Center Highway Tracking Lines (Animated Dashes) */}
          <path
            d={layout.entryPath}
            fill="none"
            stroke="#ecfdf5"
            strokeWidth="2.5"
            strokeDasharray="10 10"
            className="animate-flow-stream"
          />
          {layout.segments.map((seg, i) => (
            <path
              key={`lane-${i}`}
              d={seg.d}
              fill="none"
              stroke={seg.state === 'done' ? '#ecfdf5' : seg.state === 'active' ? '#fde68a' : '#f8fafc'}
              strokeOpacity={seg.state === 'todo' ? 0.55 : 0.95}
              strokeWidth="2.5"
              strokeDasharray="10 10"
              className={seg.state !== 'todo' ? 'animate-flow-stream' : undefined}
            />
          ))}
          <path
            d={layout.exitPath}
            fill="none"
            stroke={stageMetrics.allCompleted ? '#ecfdf5' : '#f8fafc'}
            strokeOpacity={stageMetrics.allCompleted ? 0.95 : 0.55}
            strokeWidth="2.5"
            strokeDasharray="10 10"
          />
        </svg>

        {/* Start Marker Pill */}
        {layout.points[0] && (
          <div
            style={{
              left: `${((layout.points[0].x - 86) / VIEW_W) * 100}%`,
              top: `${layout.points[0].yPct}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          >
            <span className="rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider shadow-sm">
              Start
            </span>
          </div>
        )}

        {/* Finish / Exam Goal Flag */}
        <div
          style={{
            left: `${(layout.finishX / VIEW_W) * 100}%`,
            top: `${(layout.finishY / layout.viewH) * 100}%`,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        >
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full shadow-md border-2 ${
              stageMetrics.allCompleted
                ? 'bg-amber-400 border-amber-200 text-slate-950 scale-110'
                : 'bg-card border-amber-500/60 text-amber-600 dark:text-amber-400'
            }`}
          >
            <Flag className="h-4 w-4" />
          </div>
        </div>

        {/* Interactive Day/Week Waypoints along the Zigzag Road */}
        {layout.points.map((pt) => {
          const item = schedule[pt.idx]!;
          const metric = stageMetrics.items[pt.idx]!;
          const phaseMeta = PHASE_META[metric.phase];
          const isCurrent = pt.idx === stageMetrics.currentStageIdx && !stageMetrics.allCompleted;
          const isHovered = hoveredIdx === pt.idx;

          // Keep popup inside viewport horizontally & vertically
          const popDown = pt.row === 0;
          const horizAlignClass =
            pt.col === 0
              ? 'left-0 sm:-left-6'
              : pt.col === 2
                ? 'right-0 sm:-right-6'
                : 'left-1/2 -translate-x-1/2';

          return (
            <div
              key={item.id || pt.idx}
              style={{ left: `${pt.xPct}%`, top: `${pt.yPct}%` }}
              onMouseEnter={() => setHoveredIdx(pt.idx)}
              onMouseLeave={() =>
                setHoveredIdx((prev) => (prev === pt.idx ? null : prev))
              }
              className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                isHovered ? 'z-40' : isCurrent ? 'z-30' : 'z-20'
              }`}
            >
              {/* Waypoint Circle + Period Label */}
              <button
                type="button"
                onFocus={() => setHoveredIdx(pt.idx)}
                onClick={() =>
                  setHoveredIdx((prev) => (prev === pt.idx ? null : pt.idx))
                }
                aria-label={`Milestone ${pt.idx + 1}: ${item.period} — ${item.topic}`}
                data-roadway-stop={pt.idx}
                className="group relative flex flex-col items-center focus:outline-none"
              >
                {/* Period Badge above waypoint */}
                <span
                  className={`mb-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-sm transition-all duration-200 ${
                    isHovered
                      ? 'bg-primary text-primary-foreground border-primary scale-110 shadow-md'
                      : metric.isDone
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                        : isCurrent
                          ? 'bg-amber-400/20 text-amber-800 dark:text-amber-300 border-amber-500/45'
                          : 'bg-card/95 text-foreground border-border group-hover:border-primary/50 group-hover:scale-105'
                  }`}
                >
                  {item.period}
                </span>

                {/* Circular Node Marker */}
                <span
                  className={`relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border-2 shadow-md font-bold text-xs transition-all duration-200 ${
                    metric.isDone
                      ? 'bg-emerald-500 border-emerald-200 text-white'
                      : isCurrent
                        ? 'bg-card border-primary text-primary ring-4 ring-primary/25'
                        : 'bg-card border-border text-muted-foreground group-hover:border-primary group-hover:text-foreground'
                  } ${isHovered ? 'scale-125 shadow-xl' : ''}`}
                >
                  {metric.isDone ? (
                    <Check className="h-4 w-4 stroke-[3]" />
                  ) : (
                    pt.idx + 1
                  )}
                </span>

                {/* Subtle Stage Phase Tag under waypoint */}
                <span className="mt-1 hidden sm:inline-block whitespace-nowrap rounded bg-background/85 px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground border border-border/50">
                  {item.milestoneTag || phaseMeta.shortLabel}
                </span>
              </button>

              {/* Enlarged Interactive Detail Popover on Hover / Tap */}
              {isHovered && (
                <div
                  role="dialog"
                  aria-label={`Milestone details: ${item.period}`}
                  className={`animate-greet-pop absolute ${
                    popDown ? 'top-full mt-2' : 'bottom-full mb-2'
                  } ${horizAlignClass} w-[300px] sm:w-[345px] rounded-2xl border border-primary/35 bg-card/98 backdrop-blur-xl p-4 shadow-2xl text-left space-y-2.5 z-50`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-border/70">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] px-2 py-0 ${phaseMeta.badgeClass}`}
                        >
                          {phaseMeta.label}
                        </Badge>
                        <span className="text-[11px] font-bold text-primary">
                          {item.period}
                        </span>
                      </div>
                      <h5 className="text-sm font-bold text-foreground leading-snug">
                        {pt.idx + 1}. {item.topic}
                      </h5>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground shrink-0 bg-muted px-2 py-0.5 rounded-full">
                      <Clock className="h-3 w-3 text-primary" />
                      ~{item.estimatedHours}h
                    </span>
                  </div>

                  {item.focusSummary && (
                    <p className="text-[11.5px] text-muted-foreground leading-relaxed">
                      {item.focusSummary}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-muted-foreground">
                      <span>Milestone Tasks</span>
                      <span className="text-primary">
                        {metric.done}/{metric.total} done ({metric.pct}%)
                      </span>
                    </div>

                    <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                      {item.tasks.map((task, tIdx) => {
                        const checked = Boolean(item.completedTasks?.[tIdx]);
                        return (
                          <label
                            key={tIdx}
                            className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] cursor-pointer transition-colors ${
                              checked
                                ? 'border-emerald-500/30 bg-emerald-500/8 text-muted-foreground line-through'
                                : 'border-border/70 bg-background/80 hover:border-primary/40 text-foreground'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                onToggleTask(pt.idx, tIdx, e.target.checked)
                              }
                              className="mt-0.5 accent-emerald-600"
                            />
                            <span className="leading-snug">{task}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Animated Person Character Standing on the Current Stage */}
        {walkerPoint && (
          <div
            data-roadway-walker="true"
            data-walker-stage={stageMetrics.currentStageIdx}
            style={{
              left: `${walkerPoint.xPct}%`,
              top: `${walkerPoint.yPct}%`,
            }}
            className="pointer-events-none absolute z-[35] -translate-x-1/2 -translate-y-[82%] transition-[left,top] duration-700 ease-out"
          >
            {/* Pulsing GPS Location Ring under feet */}
            <span
              className="absolute bottom-1 left-1/2 -translate-x-1/2 h-3.5 w-8 rounded-full bg-primary/35 animate-pulse blur-[1px]"
              aria-hidden="true"
            />
            <div className="relative flex flex-col items-center animate-mascot-float">
              <span className="mb-0.5 whitespace-nowrap rounded-full bg-slate-950 dark:bg-emerald-400 text-white dark:text-slate-950 px-2 py-0.5 text-[9px] font-bold shadow-md">
                {stageMetrics.allCompleted ? 'Done!' : 'You are here'}
              </span>
              <ScholarWalkerSvg />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
