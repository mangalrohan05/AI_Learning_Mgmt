'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SscAssessmentActions } from '@/components/ssc-cgl/SscAssessmentActions';
import { SscQuestionContent } from '@/components/ssc-cgl/SscQuestionContent';
import type { SscAttemptReviewResponse } from '@/lib/api';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Target,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';

type SolutionFilter = 'ALL' | 'WRONG' | 'CORRECT' | 'UNATTEMPTED' | 'NEGATIVE_TRAP' | 'SLOW';

export function AttemptReviewView({ review }: { review: SscAttemptReviewResponse }) {
  const [filter, setFilter] = useState<SolutionFilter>('ALL');

  const { attempt, cutoffBenchmark, sectionBreakdown, solutions, timeInsights, destResult } = review;

  const filteredSolutions = useMemo(() => {
    if (!solutions) return [];
    if (filter === 'ALL') return solutions;
    if (filter === 'CORRECT') return solutions.filter((s) => s.outcome === 'CORRECT');
    if (filter === 'WRONG') return solutions.filter((s) => s.outcome === 'WRONG');
    if (filter === 'UNATTEMPTED') {
      return solutions.filter(
        (s) => s.outcome === 'UNATTEMPTED' || s.outcome === 'MARKED_UNANSWERED'
      );
    }
    if (filter === 'NEGATIVE_TRAP') return solutions.filter((s) => s.speedTag === 'NEGATIVE_TRAP');
    if (filter === 'SLOW') return solutions.filter((s) => s.speedTag === 'SLOW');
    return solutions;
  }, [filter, solutions]);

  const statusMeta =
    attempt.status === 'AUTO_SUBMITTED_CHEAT'
      ? {
          label: 'Auto-Submitted (Exceeded 2 Proctoring Warnings)',
          cls: 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/30',
        }
      : attempt.status === 'TIME_UP'
        ? {
            label: 'Time Elapsed (Auto-Submitted)',
            cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
          }
        : {
            label: 'Submitted Cleanly',
            cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
          };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12" data-testid="ssc-review-view">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Button variant="ghost" size="sm" asChild className="px-0 h-7 text-muted-foreground">
            <Link href="/dashboard/ssc-cgl" className="gap-1.5">
              <ArrowLeft className="h-4 w-4" />
              Back to SSC CGL Prep Dashboard
            </Link>
          </Button>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{attempt.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={statusMeta.cls}>
              {statusMeta.label}
            </Badge>
            <Badge variant="secondary">
              {attempt.tier === 'TIER_1' ? 'Tier 1' : 'Tier 2'} · {attempt.mode}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {new Date(attempt.submittedAt).toLocaleString()}
            </span>
          </div>
        </div>

        <SscAssessmentActions attemptId={attempt.id} attemptTitle={attempt.title} />
      </div>

      {/* Cheat / Violation Audit Banner if > 0 */}
      {attempt.violationsCount > 0 && (
        <Card className="border-red-500/40 bg-red-500/8 p-4 space-y-2">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-semibold text-sm">
            <ShieldAlert className="h-4 w-4" />
            <span>
              Proctoring Audit: {attempt.violationsCount} violation strike(s) recorded
            </span>
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {attempt.violationLog.map((v, idx) => (
              <span key={idx} className="rounded bg-background/80 border border-border px-2 py-0.5">
                Strike #{v.strike}: {v.type.replace(/_/g, ' ')} at{' '}
                {new Date(v.at).toLocaleTimeString()}
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* DEST Typing Result Summary */}
      {attempt.mode === 'DEST_TYPING' && destResult ? (
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Tier 2 DEST Evaluation</h2>
              <p className="text-xs text-muted-foreground">
                Qualifying Threshold (UR): Error ≤ 20% and ≥ 85% of 2,000 target key depressions.
              </p>
            </div>
            <Badge
              className={
                destResult.qualified
                  ? 'bg-emerald-600 text-white text-sm px-3 py-1'
                  : 'bg-red-600 text-white text-sm px-3 py-1'
              }
            >
              {destResult.qualified ? 'QUALIFIED' : 'NOT QUALIFIED'}
            </Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border p-3.5">
              <p className="text-xs text-muted-foreground">Key Depressions</p>
              <p className="text-xl font-bold">{destResult.keyDepressions}</p>
            </div>
            <div className="rounded-xl border border-border p-3.5">
              <p className="text-xs text-muted-foreground">Accuracy %</p>
              <p className="text-xl font-bold text-emerald-600">{destResult.accuracyPct}%</p>
            </div>
            <div className="rounded-xl border border-border p-3.5">
              <p className="text-xs text-muted-foreground">Error Rate</p>
              <p className="text-xl font-bold text-red-600">{destResult.errorPct}%</p>
            </div>
            <div className="rounded-xl border border-border p-3.5">
              <p className="text-xs text-muted-foreground">Net Speed</p>
              <p className="text-xl font-bold">{destResult.netWpm} WPM</p>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* Scorecard Summary + General UR Cutoff Delta */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <Card className="p-4 col-span-2 lg:col-span-1 border-primary/30 bg-primary/5">
              <p className="text-xs text-muted-foreground font-medium">Net Score</p>
              <p className="text-2xl font-bold text-primary mt-1">
                {attempt.netScore} <span className="text-sm font-normal text-muted-foreground">/ {attempt.maxMarks}</span>
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground font-medium">Positive Marks</p>
              <p className="text-xl font-bold text-emerald-600 mt-1">+{attempt.positiveMarks ?? 0}</p>
              <p className="text-[11px] text-muted-foreground">{attempt.correctCount ?? 0} correct</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground font-medium">Negative Marks</p>
              <p className="text-xl font-bold text-red-600 mt-1">-{attempt.negativeMarks ?? 0}</p>
              <p className="text-[11px] text-muted-foreground">{attempt.wrongCount ?? 0} wrong</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground font-medium">Accuracy</p>
              <p className="text-xl font-bold mt-1">{attempt.accuracyPct}%</p>
              <p className="text-[11px] text-muted-foreground">{attempt.unattemptedCount ?? 0} unattempted</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground font-medium">Time Behaviour</p>
              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5">
                  <Zap className="h-3 w-3" /> {timeInsights?.fastCorrectCount || 0} fast
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 px-1.5 py-0.5">
                  <Clock className="h-3 w-3" /> {timeInsights?.slowCount || 0} slow
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-red-500/12 text-red-700 dark:text-red-300 px-1.5 py-0.5">
                  <AlertTriangle className="h-3 w-3" /> {timeInsights?.negativeTrapCount || 0} traps
                </span>
              </div>
            </Card>
          </div>

          {/* General (UR) Cutoff Standing */}
          {cutoffBenchmark && cutoffBenchmark.delta !== null && (
            <Card
              className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                cutoffBenchmark.delta >= 0
                  ? 'border-emerald-500/35 bg-emerald-500/8'
                  : 'border-amber-500/35 bg-amber-500/8'
              }`}
            >
              <div className="flex items-center gap-3">
                <Award
                  className={`h-6 w-6 shrink-0 ${
                    cutoffBenchmark.delta >= 0 ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                />
                <div>
                  <p className="text-sm font-bold">
                    {cutoffBenchmark.delta >= 0
                      ? `Qualified vs General (UR) Cutoff (+${cutoffBenchmark.delta} marks)`
                      : `${Math.abs(cutoffBenchmark.delta)} marks below General (UR) Cutoff`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Reference: {cutoffBenchmark.examCycle} {cutoffBenchmark.postGroup} —{' '}
                    <strong>{cutoffBenchmark.scaledCutoffMarks}</strong> marks ({cutoffBenchmark.sourceLabel})
                  </p>
                </div>
              </div>
              {typeof attempt.computerQualifyingScore === 'number' && (
                <Badge variant={attempt.computerQualifyingPassed ? 'default' : 'destructive'}>
                  Computer Mod-1: {attempt.computerQualifyingScore}/60 (
                  {attempt.computerQualifyingPassed ? 'Qualifying Pass' : 'Below 30% Qualifying'})
                </Badge>
              )}
            </Card>
          )}

          {/* Section Breakdown Table */}
          {sectionBreakdown && sectionBreakdown.length > 0 && (
            <Card className="p-5 space-y-3 overflow-x-auto">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Section-Wise Performance
              </h2>
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground text-left">
                    <th className="py-2 pr-3">Section</th>
                    <th className="py-2 px-2 text-center">Qs</th>
                    <th className="py-2 px-2 text-center text-emerald-600">Correct</th>
                    <th className="py-2 px-2 text-center text-red-600">Wrong</th>
                    <th className="py-2 px-2 text-center">Skipped</th>
                    <th className="py-2 px-2 text-center">Net Marks</th>
                    <th className="py-2 pl-2 text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody>
                  {sectionBreakdown.map((sec) => (
                    <tr key={sec.key} className="border-b border-border/60 last:border-0">
                      <td className="py-2.5 pr-3 font-medium">
                        {sec.label}
                        {sec.qualifyingOnly && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            Qualifying ({sec.qualifyingPassed ? 'Passed' : 'Failed'})
                          </Badge>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center">{sec.totalQuestions}</td>
                      <td className="py-2.5 px-2 text-center font-semibold text-emerald-600">{sec.correct}</td>
                      <td className="py-2.5 px-2 text-center font-semibold text-red-600">{sec.wrong}</td>
                      <td className="py-2.5 px-2 text-center text-muted-foreground">{sec.unattempted}</td>
                      <td className="py-2.5 px-2 text-center font-bold">
                        {sec.netMarks} / {sec.maxMarks}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-semibold">{sec.accuracyPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {/* Solution & Time Analytics Review */}
          {solutions && solutions.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  Detailed PYQ Solutions &amp; Time Insights
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['ALL', `All (${solutions.length})`],
                      ['WRONG', 'Wrong'],
                      ['CORRECT', 'Correct'],
                      ['UNATTEMPTED', 'Skipped'],
                      ['NEGATIVE_TRAP', 'Negative Traps (<18s)'],
                      ['SLOW', 'Slow (>75s)'],
                    ] as [SolutionFilter, string][]
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={filter === key ? 'default' : 'outline'}
                      onClick={() => setFilter(key)}
                      className="h-7 text-xs"
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredSolutions.map((sol) => (
                  <Card key={sol.questionId} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-xs px-2 py-0.5 rounded bg-muted">
                          Q.{sol.questionNo}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {sol.section.replace(/_/g, ' ')}
                        </Badge>
                        {sol.examYear && (
                          <Badge variant="secondary" className="text-[10px]">
                            PYQ {sol.examYear} {sol.shiftLabel ? `· ${sol.shiftLabel}` : ''}
                          </Badge>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" /> {sol.timeSpentSec}s
                        </span>
                        {sol.speedTag === 'NEGATIVE_TRAP' && (
                          <Badge variant="destructive" className="text-[10px]">
                            Negative Trap (&lt;18s)
                          </Badge>
                        )}
                        {sol.speedTag === 'SLOW' && (
                          <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-600">
                            Slow (&gt;75s)
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        {sol.outcome === 'CORRECT' ? (
                          <span className="text-emerald-600 inline-flex items-center gap-1">
                            <CheckCircle2 className="h-4 w-4" /> +{sol.marksAwarded}
                          </span>
                        ) : sol.outcome === 'WRONG' ? (
                          <span className="text-red-600 inline-flex items-center gap-1">
                            <XCircle className="h-4 w-4" /> {sol.marksAwarded}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            {sol.outcome === 'MARKED_UNANSWERED'
                              ? 'Marked Only (0 — Not Evaluated)'
                              : 'Unattempted (0)'}
                          </span>
                        )}
                      </div>
                    </div>

                    {sol.passageText ? (
                      <div className="space-y-2.5">
                        <details className="rounded-lg border border-border bg-muted/35 p-3 text-xs">
                          <summary className="cursor-pointer font-semibold text-foreground select-none">
                            {sol.topicTag || 'Comprehension Passage'} (click to read passage)
                          </summary>
                          <p className="mt-2 leading-relaxed text-muted-foreground whitespace-pre-wrap">
                            {sol.passageText}
                          </p>
                        </details>
                        <SscQuestionContent
                          text={sol.passagePrompt || sol.questionText}
                          tone="card"
                          className="text-sm font-medium leading-relaxed"
                        />
                      </div>
                    ) : (
                      <SscQuestionContent
                        text={sol.questionText}
                        tone="card"
                        className="text-sm font-medium leading-relaxed"
                      />
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {sol.options.map((opt, idx) => {
                        const isCorrect = idx === sol.correctOptionIndex;
                        const isChosen = idx === sol.selectedIdx;
                        let boxCls = 'border-border bg-card';
                        if (isCorrect) boxCls = 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-medium';
                        else if (isChosen && !isCorrect) boxCls = 'border-red-500 bg-red-500/10 text-red-800 dark:text-red-200';

                        return (
                          <div
                            key={idx}
                            className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${boxCls}`}
                          >
                            <span>
                              <strong>({String.fromCharCode(65 + idx)})</strong> {opt}
                            </span>
                            {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                            {isChosen && !isCorrect && <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />}
                          </div>
                        );
                      })}
                    </div>

                    {sol.explanation && (
                      <div className="rounded-lg bg-muted/50 border border-border/70 px-3.5 py-2.5 text-xs text-muted-foreground leading-relaxed">
                        <strong className="text-foreground">Explanation:</strong> {sol.explanation}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
