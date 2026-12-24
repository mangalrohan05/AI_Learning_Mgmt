'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SscAssessmentActions } from '@/components/ssc-cgl/SscAssessmentActions';
import { SscQuestionContent } from '@/components/ssc-cgl/SscQuestionContent';
import type { GateAttemptReviewResponse } from '@/lib/api';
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

interface GateReviewViewProps {
  review: GateAttemptReviewResponse;
}

export function GateReviewView({ review }: GateReviewViewProps) {
  const { attempt, cutoffBenchmark, subjectBreakdown, typeBreakdown, solutions } = review;
  const [filter, setFilter] = useState<'ALL' | 'WRONG' | 'CORRECT' | 'UNATTEMPTED' | 'MSQ' | 'NAT'>(
    'ALL'
  );
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');

  const filteredSolutions = useMemo(() => {
    return (solutions || []).filter((sol) => {
      if (subjectFilter !== 'ALL' && sol.subject !== subjectFilter) return false;
      if (filter === 'CORRECT') return sol.outcome === 'CORRECT';
      if (filter === 'WRONG') return sol.outcome === 'WRONG';
      if (filter === 'UNATTEMPTED') {
        return sol.outcome === 'UNATTEMPTED' || sol.outcome === 'MARKED_UNANSWERED';
      }
      if (filter === 'MSQ') return sol.questionType === 'MSQ';
      if (filter === 'NAT') return sol.questionType === 'NAT';
      return true;
    });
  }, [solutions, filter, subjectFilter]);

  const normalizedScore =
    attempt.maxMarks > 0
      ? Number(((attempt.netScore / attempt.maxMarks) * 100).toFixed(2))
      : attempt.netScore;

  return (
    <div className="space-y-6 pb-10">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link
              href={`/dashboard/gate?stream=${attempt.stream}`}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              GATE {attempt.stream === 'CSE' ? 'CSE / IT' : 'DA'} Hub
            </Link>
            <span>·</span>
            <span>{attempt.mode}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{attempt.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SscAssessmentActions
            attemptId={attempt.id}
            attemptTitle={attempt.title}
            examDomain="gate"
          />
          <Badge
            variant={attempt.status === 'AUTO_SUBMITTED_CHEAT' ? 'destructive' : 'secondary'}
            className="text-xs px-3 py-1"
          >
            {attempt.status.replace(/_/g, ' ')}
          </Badge>
        </div>
      </div>

      {attempt.status === 'AUTO_SUBMITTED_CHEAT' && (
        <Card className="p-4 border-rose-500/40 bg-rose-500/10 flex items-center gap-3 text-sm">
          <ShieldAlert className="h-5 w-5 text-rose-500 shrink-0" />
          <div>
            <strong>Auto-Submitted on Proctoring Violation Limit:</strong> Recorded{' '}
            {attempt.violationsCount} focus/fullscreen warnings. Saved responses were graded strictly.
          </div>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Net GATE Score</span>
            <Award className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {attempt.netScore.toFixed(2)}{' '}
            <span className="text-sm font-normal text-muted-foreground">/ {attempt.maxMarks}</span>
          </div>
          <div className="text-xs text-muted-foreground">
            Normalized: {normalizedScore} / 100
          </div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Official Cutoff Check</span>
            <Target className="h-4 w-4 text-amber-500" />
          </div>
          {cutoffBenchmark ? (
            <>
              <div
                className={`text-2xl font-bold tabular-nums ${
                  normalizedScore >= cutoffBenchmark.generalCutoff
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {normalizedScore >= cutoffBenchmark.generalCutoff ? 'QUALIFIED (GEN)' : 'BELOW GEN'}
              </div>
              <div className="text-xs text-muted-foreground">
                GEN {cutoffBenchmark.generalCutoff} · OBC {cutoffBenchmark.obcEwsCutoff} · IIT{' '}
                {cutoffBenchmark.iitTargetMarks}
              </div>
            </>
          ) : (
            <div className="text-lg font-bold">—</div>
          )}
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Accuracy &amp; Marks Mix</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{attempt.accuracyPct.toFixed(1)}%</div>
          <div className="text-xs text-muted-foreground">
            <span className="text-emerald-600 dark:text-emerald-400">
              +{attempt.positiveMarks.toFixed(2)}
            </span>{' '}
            /{' '}
            <span className="text-rose-600 dark:text-rose-400">
              -{attempt.negativeMarks.toFixed(2)} MCQ penalty
            </span>
          </div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Question Outcome Split</span>
            <Zap className="h-4 w-4 text-sky-500" />
          </div>
          <div className="text-lg font-bold tabular-nums">
            {attempt.correctCount}✓ · {attempt.wrongCount}✗ · {attempt.unattemptedCount} skip
          </div>
          <div className="text-xs text-muted-foreground">
            Warnings: {attempt.violationsCount} / 2
          </div>
        </Card>
      </div>

      {/* Breakdown by Question Type (MCQ / MSQ / NAT) & Subjects */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5 p-5 space-y-3">
          <h2 className="font-semibold text-sm">Question Format Breakdown (MCQ / MSQ / NAT)</h2>
          <div className="space-y-2.5">
            {typeBreakdown.map((tb) => (
              <div
                key={tb.questionType}
                className="rounded-lg border border-border p-3 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-foreground">{tb.questionType}</div>
                  <div className="text-muted-foreground">
                    {tb.correct}✓ · {tb.wrong}✗ · {tb.unattempted} skipped
                    {tb.questionType !== 'MCQ' && ' (0 Neg)'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-sm tabular-nums">
                    {tb.netMarks.toFixed(2)} / {tb.maxMarks}
                  </div>
                  <div className="text-muted-foreground">{tb.accuracyPct.toFixed(1)}% acc</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7 p-5 space-y-3">
          <h2 className="font-semibold text-sm">Subject-Wise Score &amp; Accuracy</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Subject</th>
                  <th className="py-2 px-2 font-medium text-right">Net Marks</th>
                  <th className="py-2 px-2 font-medium text-right">Correct / Wrong</th>
                  <th className="py-2 pl-2 font-medium text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {subjectBreakdown.map((sb) => (
                  <tr key={sb.subject} className="border-b border-border/50 last:border-b-0">
                    <td className="py-2 pr-3 font-medium">{sb.subject}</td>
                    <td className="py-2 px-2 text-right font-semibold tabular-nums">
                      {sb.netMarks.toFixed(2)} / {sb.maxMarks}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums">
                      <span className="text-emerald-600 dark:text-emerald-400">{sb.correct}</span> /{' '}
                      <span className="text-rose-600 dark:text-rose-400">{sb.wrong}</span>
                    </td>
                    <td className="py-2 pl-2 text-right tabular-nums">
                      {sb.accuracyPct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Solution Filter Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'ALL', label: `All (${solutions.length})` },
              { key: 'WRONG', label: `Wrong (${attempt.wrongCount})` },
              { key: 'CORRECT', label: `Correct (${attempt.correctCount})` },
              { key: 'UNATTEMPTED', label: `Skipped (${attempt.unattemptedCount})` },
              { key: 'MSQ', label: 'MSQ Only' },
              { key: 'NAT', label: 'NAT Only' },
            ] as const
          ).map((f) => (
            <Button
              key={f.key}
              type="button"
              size="sm"
              variant={filter === f.key ? 'default' : 'outline'}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
        >
          <option value="ALL">All Subjects</option>
          {subjectBreakdown.map((sb) => (
            <option key={sb.subject} value={sb.subject}>
              {sb.subject}
            </option>
          ))}
        </select>
      </Card>

      {/* Solution Cards */}
      <div className="space-y-4">
        {filteredSolutions.map((sol) => {
          const isCorrect = sol.outcome === 'CORRECT';
          const isWrong = sol.outcome === 'WRONG';
          return (
            <Card key={sol.questionId} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="font-bold">
                    Q{sol.questionNo}
                  </Badge>
                  <Badge variant="secondary">{sol.subject}</Badge>
                  <Badge className="bg-primary/15 text-primary border border-primary/25 hover:bg-primary/20">
                    {sol.questionType} · +{sol.marks}M
                  </Badge>
                  {sol.examYear && (
                    <span className="text-muted-foreground">GATE {sol.examYear}</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                    <Clock className="h-3 w-3" />
                    {sol.timeSpentSec}s
                  </span>
                  {sol.speedTag === 'NEGATIVE_TRAP' && (
                    <Badge variant="destructive" className="text-[10px]">
                      Negative Trap
                    </Badge>
                  )}
                  <Badge
                    className={
                      isCorrect
                        ? 'bg-emerald-600 text-white'
                        : isWrong
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-500 text-white'
                    }
                  >
                    {sol.outcome} ({sol.marksAwarded >= 0 ? `+${sol.marksAwarded}` : sol.marksAwarded}
                    )
                  </Badge>
                </div>
              </div>

              <SscQuestionContent
                text={sol.questionText}
                tone="card"
                className="text-sm font-medium leading-relaxed"
              />

              {sol.questionType === 'NAT' ? (
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  <div
                    className={`rounded-lg border p-3 ${
                      isCorrect
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : isWrong
                          ? 'border-rose-500 bg-rose-500/10'
                          : 'border-border bg-muted/30'
                    }`}
                  >
                    <span className="text-muted-foreground block">Your NAT Response</span>
                    <strong className="text-sm font-mono">
                      {sol.natAnswer || 'Unattempted'}
                    </strong>
                  </div>
                  <div className="rounded-lg border border-emerald-500 bg-emerald-500/10 p-3">
                    <span className="text-muted-foreground block">Official Answer Range</span>
                    <strong className="text-sm font-mono text-emerald-600 dark:text-emerald-400">
                      {sol.natDisplayAnswer || 'N/A'}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2">
                  {sol.options.map((opt, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    const isKey = sol.correctOptionIndices.includes(idx);
                    const isPick = sol.selectedIndices.includes(idx);
                    return (
                      <div
                        key={idx}
                        className={`rounded-lg border px-3 py-2 text-xs sm:text-sm flex items-start gap-2 ${
                          isKey
                            ? 'border-emerald-500 bg-emerald-500/10 font-medium'
                            : isPick
                              ? 'border-rose-500 bg-rose-500/10'
                              : 'border-border bg-muted/20'
                        }`}
                      >
                        <span className="font-bold shrink-0">({letter})</span>
                        <span className="flex-1 whitespace-pre-wrap">{opt}</span>
                        {isKey && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        )}
                        {!isKey && isPick && (
                          <XCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {sol.explanation && (
                <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap">
                  <strong className="text-foreground">Solution:</strong> {sol.explanation}
                </div>
              )}
            </Card>
          );
        })}

        {filteredSolutions.length === 0 && (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            <AlertTriangle className="h-6 w-6 mx-auto mb-2 opacity-60" />
            No questions match this filter combination.
          </Card>
        )}
      </div>
    </div>
  );
}
