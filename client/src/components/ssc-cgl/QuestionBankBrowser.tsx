'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import {
  api,
  SscBankListResponse,
  SscBankQuestionItem,
  SscSection,
  SscTier,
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
  X,
} from 'lucide-react';
import { toast } from 'sonner';

type TierFilter = 'ALL' | SscTier;
type SectionFilter = 'ALL' | SscSection;
type BankEnglishFilter = 'ALL' | 'STANDALONE_ONLY' | 'PASSAGE_ONLY';

const TIER_TABS: { key: TierFilter; label: string }[] = [
  { key: 'ALL', label: 'All Tiers' },
  { key: 'TIER_1', label: 'Tier 1' },
  { key: 'TIER_2', label: 'Tier 2' },
];

const SUBJECT_TABS: { key: SectionFilter; label: string }[] = [
  { key: 'ALL', label: 'All Subjects' },
  { key: 'REASONING', label: 'Reasoning' },
  { key: 'GENERAL_AWARENESS', label: 'General Awareness' },
  { key: 'QUANT', label: 'Quant' },
  { key: 'ENGLISH', label: 'English' },
  { key: 'COMPUTER', label: 'Computer' },
];

const SECTION_SHORT: Record<SscSection, string> = {
  REASONING: 'Reasoning',
  GENERAL_AWARENESS: 'General Awareness',
  QUANT: 'Quantitative Aptitude',
  ENGLISH: 'English',
  COMPUTER: 'Computer Knowledge',
};

const PAGE_SIZE = 15;

export function QuestionBankBrowser() {
  const { getToken } = useAppAuth();
  const [tier, setTier] = useState<TierFilter>('ALL');
  const [section, setSection] = useState<SectionFilter>('ALL');
  const [englishFocus, setEnglishFocus] = useState<BankEnglishFilter>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [bankData, setBankData] = useState<SscBankListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealAll, setRevealAll] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Debounce search query cleanly
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await api.getSscBankQuestions(token, {
        tier,
        section,
        englishFocus: section === 'ENGLISH' ? englishFocus : 'ALL',
        search: debouncedSearch || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setBankData(res);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load question bank');
    } finally {
      setLoading(false);
    }
  }, [getToken, tier, section, englishFocus, debouncedSearch, page]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  function handleTierChange(nextTier: TierFilter) {
    setTier(nextTier);
    setPage(1);
  }

  function handleSectionChange(nextSection: SectionFilter) {
    setSection(nextSection);
    if (nextSection !== 'ENGLISH') setEnglishFocus('ALL');
    setPage(1);
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    const el = document.getElementById('question-bank');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toggleQuestionReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const items = bankData?.items || [];
  const total = bankData?.total ?? 0;
  const totalPages = bankData?.totalPages ?? 1;
  const facets = bankData?.facets;
  const startIdx = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(page * PAGE_SIZE, total);

  return (
    <Card id="question-bank" className="overflow-hidden atelier-card space-y-5 p-5 sm:p-6">
      {/* Section Header & Search / Answer Reveal Controls */}
      <div className="-mx-5 -mt-5 sm:-mx-6 sm:-mt-6 px-5 py-4 sm:px-6 bg-notebook-paper border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="pl-6 sm:pl-7">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" />
            PYQ Question Bank
          </h2>
          <p className="text-xs text-muted-foreground">
            Browse all verified SSC CGL questions separated by Tier and Subject for targeted revision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search topic, year, keyword..."
              className="pl-8 pr-8 h-8 text-xs"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant={revealAll ? 'default' : 'outline'}
            onClick={() => setRevealAll((v) => !v)}
            className="h-8 text-xs gap-1.5"
          >
            {revealAll ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {revealAll ? 'Hide Answers' : 'Reveal All Answers'}
          </Button>
        </div>
      </div>

      {/* Tier Filter Row */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            Tier:
          </span>
          {TIER_TABS.map((t) => {
            const count = facets?.byTier[t.key];
            const active = tier === t.key;
            return (
              <Button
                key={t.key}
                type="button"
                size="sm"
                variant={active ? 'default' : 'outline'}
                onClick={() => handleTierChange(t.key)}
                className="h-7 text-xs gap-1.5"
              >
                <span>{t.label}</span>
                {typeof count === 'number' && (
                  <span className={`text-[10px] ${active ? 'opacity-90' : 'text-muted-foreground'}`}>
                    ({count})
                  </span>
                )}
              </Button>
            );
          })}
        </div>

        {/* Subject / Section Filter Row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            Subject:
          </span>
          {SUBJECT_TABS.map((s) => {
            const count = facets?.bySection[s.key];
            const active = section === s.key;
            return (
              <Button
                key={s.key}
                type="button"
                size="sm"
                variant={active ? 'default' : 'outline'}
                onClick={() => handleSectionChange(s.key)}
                className="h-7 text-xs gap-1.5"
              >
                <span>{s.label}</span>
                {typeof count === 'number' && (
                  <span className={`text-[10px] ${active ? 'opacity-90' : 'text-muted-foreground'}`}>
                    ({count})
                  </span>
                )}
              </Button>
            );
          })}
        </div>

        {/* English Passage vs Standalone Sub-filter */}
        {section === 'ENGLISH' && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
              English Type:
            </span>
            {(
              [
                ['ALL', `All (${(facets?.englishSplit.standalone ?? 0) + (facets?.englishSplit.passage ?? 0)})`],
                ['STANDALONE_ONLY', `Grammar & Vocab (${facets?.englishSplit.standalone ?? 0})`],
                ['PASSAGE_ONLY', `Comprehension Passages (${facets?.englishSplit.passage ?? 0})`],
              ] as [BankEnglishFilter, string][]
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={englishFocus === key ? 'secondary' : 'ghost'}
                onClick={() => {
                  setEnglishFocus(key);
                  setPage(1);
                }}
                className="h-7 text-xs border border-border/70"
              >
                {label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* Results Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground bg-muted/35 border border-border/60 rounded-lg px-3.5 py-2">
        <span>
          Showing <strong className="text-foreground">{startIdx}–{endIdx}</strong> of{' '}
          <strong className="text-foreground">{total}</strong> questions
        </span>
        <span>
          Page <strong className="text-foreground">{page}</strong> of{' '}
          <strong className="text-foreground">{totalPages}</strong>
        </span>
      </div>

      {/* Question Cards List */}
      {loading && !bankData ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground space-y-2">
          <p>No questions match the selected Tier / Subject / Search filter.</p>
          {(tier !== 'ALL' || section !== 'ALL' || debouncedSearch) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setTier('ALL');
                setSection('ALL');
                setEnglishFocus('ALL');
                setSearchInput('');
                setPage(1);
              }}
              className="text-xs"
            >
              Reset Filters
            </Button>
          )}
        </div>
      ) : (
        <div className={`space-y-3 ${loading ? 'opacity-65 transition-opacity' : ''}`}>
          {items.map((q: SscBankQuestionItem, idx: number) => {
            const globalNo = startIdx + idx;
            const showAnswer = revealAll || Boolean(revealedIds[q.id]);

            return (
              <div
                key={q.id}
                className="rounded-xl border border-border bg-card p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-muted text-foreground">
                      #{globalNo}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {q.sourceTier === 'TIER_1' ? 'Tier 1' : 'Tier 2'}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {SECTION_SHORT[q.section]}
                    </Badge>
                    {q.topicTag && (
                      <Badge variant="outline" className="text-[10px] text-primary border-primary/30">
                        {q.topicTag}
                      </Badge>
                    )}
                    {q.examYear && (
                      <span className="text-[11px] text-muted-foreground">
                        PYQ {q.examYear} {q.shiftLabel ? `· ${q.shiftLabel}` : ''}
                      </span>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleQuestionReveal(q.id)}
                    className="h-7 text-[11px] gap-1 text-primary"
                  >
                    {showAnswer ? (
                      <>
                        <EyeOff className="h-3 w-3" /> Hide Answer
                      </>
                    ) : (
                      <>
                        <Eye className="h-3 w-3" /> Show Answer
                      </>
                    )}
                  </Button>
                </div>

                {q.passageText && (
                  <details className="rounded-lg border border-border bg-muted/35 p-3 text-xs">
                    <summary className="cursor-pointer font-semibold text-foreground select-none">
                      {q.topicTag || 'Comprehension Passage'} (click to read full passage)
                    </summary>
                    <p className="mt-2 leading-relaxed text-muted-foreground whitespace-pre-wrap">
                      {q.passageText}
                    </p>
                  </details>
                )}

                <SscQuestionContent
                  text={q.passagePrompt || q.questionText}
                  tone="card"
                  className="text-sm font-medium text-foreground leading-relaxed"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = showAnswer && optIdx === q.correctOptionIndex;
                    return (
                      <div
                        key={optIdx}
                        className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                          isCorrect
                            ? 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-medium'
                            : 'border-border/80 bg-background/60 text-foreground'
                        }`}
                      >
                        <span>
                          <strong className="mr-1.5 text-muted-foreground">
                            ({String.fromCharCode(65 + optIdx)})
                          </strong>
                          {opt}
                        </span>
                        {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                      </div>
                    );
                  })}
                </div>

                {showAnswer && q.explanation && (
                  <div className="rounded-lg bg-muted/50 border border-border/70 px-3.5 py-2.5 text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                    <strong className="text-foreground">Solution: </strong>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <p className="text-xs text-muted-foreground">
            Showing {startIdx}–{endIdx} of {total}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => handlePageChange(page - 1)}
              className="h-8 text-xs gap-1"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </Button>
            <span className="text-xs font-medium px-2">
              {page} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= totalPages || loading}
              onClick={() => handlePageChange(page + 1)}
              className="h-8 text-xs gap-1"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
