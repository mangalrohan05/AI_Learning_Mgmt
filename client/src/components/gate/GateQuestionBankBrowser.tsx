'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import {
  api,
  GateBankListResponse,
  GateQuestionType,
  GateStream,
} from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { SscQuestionContent } from '@/components/ssc-cgl/SscQuestionContent';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';

export function GateQuestionBankBrowser() {
  const { getToken } = useAppAuth();

  const [stream, setStream] = useState<'ALL' | GateStream>('ALL');
  const [subject, setSubject] = useState<string>('ALL');
  const [questionType, setQuestionType] = useState<'ALL' | GateQuestionType>('ALL');
  const [marks, setMarks] = useState<'ALL' | 1 | 2>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<GateBankListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const availableSubjects = useMemo(() => {
    if (!data?.stats) return [];
    const out = new Set<string>();
    if (stream === 'ALL' || stream === 'CSE') {
      for (const s of data.stats.streams.CSE.subjects) out.add(s);
    }
    if (stream === 'ALL' || stream === 'DA') {
      for (const s of data.stats.streams.DA.subjects) out.add(s);
    }
    return Array.from(out);
  }, [data?.stats, stream]);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await api.getGateBankQuestions(token, {
        stream,
        subject,
        questionType,
        marks,
        search,
        page,
        limit: 12,
      });
      setData(res);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load GATE question bank');
    } finally {
      setLoading(false);
    }
  }, [getToken, stream, subject, questionType, marks, search, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadQuestions();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadQuestions]);

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-5">
      {/* Filter Controls Card */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', label: `All (${data?.stats.totalQuestions ?? 0})` },
                { key: 'CSE', label: `CSE / IT (${data?.stats.byStream.CSE ?? 0})` },
                { key: 'DA', label: `Data Science & AI (${data?.stats.byStream.DA ?? 0})` },
              ] as const
            ).map((btn) => (
              <Button
                key={btn.key}
                type="button"
                size="sm"
                variant={stream === btn.key ? 'default' : 'outline'}
                onClick={() => {
                  setStream(btn.key);
                  setSubject('ALL');
                  setPage(1);
                }}
              >
                {btn.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'MCQ', 'MSQ', 'NAT'] as const).map((qt) => (
              <Button
                key={qt}
                type="button"
                size="sm"
                variant={questionType === qt ? 'default' : 'outline'}
                onClick={() => {
                  setQuestionType(qt);
                  setPage(1);
                }}
              >
                {qt === 'ALL' ? 'All Types' : qt}
              </Button>
            ))}

            {(['ALL', 1, 2] as const).map((m) => (
              <Button
                key={String(m)}
                type="button"
                size="sm"
                variant={marks === m ? 'secondary' : 'outline'}
                onClick={() => {
                  setMarks(m);
                  setPage(1);
                }}
              >
                {m === 'ALL' ? '1 & 2 Marks' : `${m} Mark`}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5 relative">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search topics, SQL, recurrences, Eigenvalues..."
              className="pl-9"
            />
          </div>

          <div className="sm:col-span-7">
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              aria-label="Filter by subject"
            >
              <option value="ALL">All Subjects ({availableSubjects.length})</option>
              {availableSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
        <span>
          Showing {data?.data.length ?? 0} of {data?.meta.total ?? 0} verified GATE questions
        </span>
        <span>
          Page {data?.meta.page ?? 1} of {Math.max(1, data?.meta.totalPages ?? 1)}
        </span>
      </div>

      {/* Question Cards */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : !data || data.data.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <BookOpen className="h-8 w-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-medium">No GATE questions matched these filters.</p>
          <p className="text-xs text-muted-foreground">
            Try resetting the subject, question type, or keyword filter.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {data.data.map((q) => {
            const revealed = Boolean(revealedIds[q.id]);
            return (
              <Card key={q.id} className="p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="font-semibold">
                      {q.stream === 'CSE' ? 'GATE CSE/IT' : 'GATE DA'}
                    </Badge>
                    <Badge variant="secondary">{q.subject}</Badge>
                    <Badge className="bg-primary/15 text-primary border border-primary/25 hover:bg-primary/20">
                      {q.questionType} · +{q.marks}M
                    </Badge>
                    {q.questionType === 'MCQ' ? (
                      <Badge variant="outline" className="text-rose-600 dark:text-rose-400">
                        -{q.marks === 2 ? '2/3' : '1/3'} Neg
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400">
                        0 Neg
                      </Badge>
                    )}
                    {q.shiftLabel && (
                      <span className="text-[11px] text-muted-foreground">{q.shiftLabel}</span>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => toggleReveal(q.id)}
                    className="gap-1.5 text-xs"
                  >
                    {revealed ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hide Solution
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Show Key &amp; Solution
                      </>
                    )}
                  </Button>
                </div>

                <SscQuestionContent
                  text={q.questionText}
                  tone="card"
                  className="text-sm font-medium text-foreground leading-relaxed"
                />

                {q.options && q.options.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isCorrect = revealed && q.correctOptionIndices.includes(idx);
                      return (
                        <div
                          key={idx}
                          className={`rounded-lg border px-3 py-2 text-xs sm:text-sm flex items-start gap-2 ${
                            isCorrect
                              ? 'border-emerald-500 bg-emerald-500/10 text-foreground font-medium'
                              : 'border-border bg-muted/25 text-foreground/90'
                          }`}
                        >
                          <span className="font-bold shrink-0">({letter})</span>
                          <span className="flex-1 whitespace-pre-wrap">{opt}</span>
                          {isCorrect && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {revealed && (
                  <div className="rounded-lg border border-primary/25 bg-primary/5 p-3.5 space-y-2 text-xs sm:text-sm">
                    <div className="font-semibold text-foreground">
                      Official Answer:{' '}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {q.questionType === 'NAT'
                          ? q.natDisplayAnswer
                          : q.correctOptionIndices
                              .map((i) => `(${String.fromCharCode(65 + i)})`)
                              .join(', ')}
                      </span>
                    </div>
                    {q.explanation && (
                      <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {data && data.meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="gap-1"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <span className="text-xs font-medium px-2">
            Page {page} / {data.meta.totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= data.meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="gap-1"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
