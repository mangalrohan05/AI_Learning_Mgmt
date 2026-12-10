'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import {
  api,
  CurriculumSourceType,
  CurriculumTrack,
  DeepDiveMode,
  LessonCitation,
  LessonDeepDive,
  LessonUnitSummary,
  Material,
  MicroCheckState,
  TeachingLevel,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/ui/markdown';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Edit2,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { MaterialReaderDialog } from '@/components/materials/MaterialReaderDialog';

interface CourseLearnProps {
  courseId: string;
  materials: Material[];
  isCourseOwner?: boolean;
  currentUserId?: string;
}

interface DoubtMessage {
  id: string;
  question: string;
  answer: string;
  sources: LessonCitation[];
}

export function CourseLearn({
  courseId,
  materials,
  isCourseOwner = false,
  currentUserId,
}: CourseLearnProps) {
  const { getToken } = useAppAuth();
  const readyMaterialsCount = materials.filter((m) => m.status === 'READY').length;

  // Tracks & Active Selection
  const [tracks, setTracks] = useState<CurriculumTrack[]>([]);
  const [loadingTracks, setLoadingTracks] = useState(true);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  // Blueprint Setup Form State
  const [showBuilder, setShowBuilder] = useState(false);
  const [sourceType, setSourceType] = useState<CurriculumSourceType>('TOPIC');
  const [level, setLevel] = useState<TeachingLevel>('INTERMEDIATE');
  const [topicInput, setTopicInput] = useState('');
  const [syllabusInput, setSyllabusInput] = useState('');
  const [creatingBlueprint, setCreatingBlueprint] = useState(false);

  // Outline Editing & Collapse State
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [editingOutline, setEditingOutline] = useState(false);
  const [draftUnits, setDraftUnits] = useState<LessonUnitSummary[]>([]);
  const [newPartModule, setNewPartModule] = useState('');
  const [newPartTitle, setNewPartTitle] = useState('');
  const [savingOutline, setSavingOutline] = useState(false);

  // Active Unit Content & Streaming State
  const [lessonMarkdown, setLessonMarkdown] = useState('');
  const [citations, setCitations] = useState<LessonCitation[]>([]);
  const [grounded, setGrounded] = useState(false);
  const [showCitations, setShowCitations] = useState(false);
  const [deepDives, setDeepDives] = useState<LessonDeepDive[]>([]);
  const [microCheck, setMicroCheck] = useState<MicroCheckState>({
    completed: false,
    score: null,
    items: [],
  });
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [submittingComplete, setSubmittingComplete] = useState(false);

  // Deep-dive controls
  const [deepDiveLoadingMode, setDeepDiveLoadingMode] = useState<DeepDiveMode | null>(null);
  const [customDeepPrompt, setCustomDeepPrompt] = useState('');

  // Inline doubt resolver state
  const [doubtOpen, setDoubtOpen] = useState(false);
  const [doubtInput, setDoubtInput] = useState('');
  const [askingDoubt, setAskingDoubt] = useState(false);
  const [doubtMessages, setDoubtMessages] = useState<DoubtMessage[]>([]);
  const [readerTarget, setReaderTarget] = useState<{
    materialId: string;
    materialName: string;
    snippet?: string;
  } | null>(null);

  const streamAbortRef = useRef<AbortController | null>(null);

  const activeTrack = tracks.find((t) => t.id === selectedTrackId) || tracks[0] || null;
  const activeUnitSummary =
    activeTrack?.units.find((u) => u.id === selectedUnitId) || activeTrack?.units[0] || null;

  const canModifyTrack =
    Boolean(isCourseOwner) ||
    Boolean(activeTrack && currentUserId && activeTrack.createdById === currentUserId);

  const loadTracks = useCallback(
    async (preferTrackId?: string, preferUnitId?: string) => {
      setLoadingTracks(true);
      try {
        const token = await getToken();
        if (!token) return;
        const data = await api.getCurriculumTracks(token, courseId);
        setTracks(data);

        if (data.length === 0) {
          setShowBuilder(true);
          setSelectedTrackId(null);
          setSelectedUnitId(null);
        } else {
          setShowBuilder(false);
          const targetTrack =
            data.find((t) => t.id === (preferTrackId || selectedTrackId)) || data[0]!;
          setSelectedTrackId(targetTrack.id);

          const defaultUnit =
            targetTrack.units.find((u) => u.id === preferUnitId) ||
            targetTrack.units.find((u) => !u.completed) ||
            targetTrack.units[0] ||
            null;
          setSelectedUnitId(defaultUnit?.id || null);
        }
      } catch (err: any) {
        toast.error(err.message || 'Failed to load learning tracks');
      } finally {
        setLoadingTracks(false);
      }
    },
    [courseId, getToken, selectedTrackId]
  );

  useEffect(() => {
    loadTracks();
    return () => {
      streamAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const startLessonStream = useCallback(
    async (unitId: string, force = false) => {
      streamAbortRef.current?.abort();
      const controller = new AbortController();
      streamAbortRef.current = controller;

      setStreaming(true);
      setStreamStatus(force ? 'Regenerating this lesson...' : 'Preparing lesson...');
      if (force) {
        setLessonMarkdown('');
        setMicroCheck({ completed: false, score: null, items: [] });
        setDeepDives([]);
      }

      try {
        const token = await getToken();
        if (!token) throw new Error('Not authenticated');

        let accumulated = '';
        await api.streamLessonUnit(token, unitId, {
          force,
          signal: controller.signal,
          onStatus: (msg) => setStreamStatus(msg),
          onCitations: (payload) => {
            setGrounded(Boolean(payload?.grounded));
            setCitations(payload?.sources || []);
          },
          onChunk: (delta) => {
            accumulated += delta;
            setLessonMarkdown(accumulated);
          },
          onMicroCheck: (state) => {
            setMicroCheck(state);
          },
          onDone: ({ cached }) => {
            setStreamStatus(null);
            setStreaming(false);
            if (!cached) {
              setTracks((prev) =>
                prev.map((tr) => ({
                  ...tr,
                  units: tr.units.map((u) =>
                    u.id === unitId
                      ? { ...u, status: 'GENERATED', hasContent: true }
                      : u
                  ),
                }))
              );
            }
          },
        });
      } catch (err: any) {
        if (controller.signal.aborted) return;
        setStreamStatus(null);
        setStreaming(false);
        toast.error(err?.message || 'Failed to stream lesson');
      }
    },
    [getToken]
  );

  // Load selected unit details (or stream automatically if not yet generated)
  useEffect(() => {
    if (!selectedUnitId || showBuilder) return;

    let cancelled = false;
    streamAbortRef.current?.abort();

    setLessonMarkdown('');
    setCitations([]);
    setGrounded(false);
    setShowCitations(false);
    setDeepDives([]);
    setMicroCheck({ completed: false, score: null, items: [] });
    setSelectedAnswers({});
    setStreamStatus(null);
    setDoubtMessages([]);
    setDoubtInput('');

    async function loadOrStreamUnit() {
      try {
        const token = await getToken();
        if (!token || cancelled) return;
        const detail = await api.getLessonUnit(token, selectedUnitId!);
        if (cancelled) return;

        setCitations(detail.citations || []);
        setGrounded(Boolean(detail.grounded));
        setDeepDives(detail.deepDives || []);
        setMicroCheck(detail.microCheck);

        if (detail.contentMarkdown && detail.status === 'GENERATED') {
          setLessonMarkdown(detail.contentMarkdown);
        } else {
          startLessonStream(selectedUnitId!, false);
        }
      } catch (err: any) {
        if (!cancelled) {
          toast.error(err?.message || 'Failed to load lesson part');
        }
      }
    }

    loadOrStreamUnit();
    return () => {
      cancelled = true;
      streamAbortRef.current?.abort();
    };
  }, [selectedUnitId, showBuilder, getToken, startLessonStream]);

  async function handleCreateBlueprint(e: React.FormEvent) {
    e.preventDefault();
    setCreatingBlueprint(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const created = await api.createCurriculumBlueprint(token, courseId, {
        sourceType,
        level,
        topic: topicInput.trim() || undefined,
        syllabusText: syllabusInput.trim() || undefined,
      });

      toast.success(`Created learning plan "${created.title}"`);
      setTopicInput('');
      setSyllabusInput('');
      setShowBuilder(false);
      setTracks((prev) => [created, ...prev]);
      setSelectedTrackId(created.id);
      setSelectedUnitId(created.units[0]?.id || null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate learning plan');
    } finally {
      setCreatingBlueprint(false);
    }
  }

  async function handleDeleteTrack() {
    if (!activeTrack) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await api.deleteCurriculumTrack(token, courseId, activeTrack.id);
      toast.success(`Deleted "${activeTrack.title}"`);
      const remaining = tracks.filter((t) => t.id !== activeTrack.id);
      setTracks(remaining);
      if (remaining.length === 0) {
        setSelectedTrackId(null);
        setSelectedUnitId(null);
        setShowBuilder(true);
      } else {
        setSelectedTrackId(remaining[0]!.id);
        setSelectedUnitId(remaining[0]!.units[0]?.id || null);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete learning plan');
    }
  }

  function startEditingOutline() {
    if (!activeTrack) return;
    setDraftUnits(activeTrack.units.map((u) => ({ ...u })));
    setNewPartModule(activeTrack.units[activeTrack.units.length - 1]?.moduleTitle || 'Module 1');
    setNewPartTitle('');
    setEditingOutline(true);
  }

  function moveDraftUnit(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= draftUnits.length) return;
    setDraftUnits((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item!);
      return copy;
    });
  }

  function addDraftPart() {
    if (!newPartTitle.trim()) return;
    setDraftUnits((prev) => [
      ...prev,
      {
        id: '',
        orderIndex: prev.length,
        moduleTitle: newPartModule.trim() || 'Module 1',
        title: newPartTitle.trim(),
        estimatedMinutes: 15,
        learningObjectives: [newPartTitle.trim()],
        searchQueries: [newPartTitle.trim()],
        status: 'READY_TO_START',
        hasContent: false,
        completed: false,
        microCheckScore: null,
      },
    ]);
    setNewPartTitle('');
  }

  async function saveOutline() {
    if (!activeTrack || draftUnits.length === 0) {
      toast.error('Keep at least one part in the outline');
      return;
    }
    setSavingOutline(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      const updated = await api.updateCurriculumUnits(
        token,
        courseId,
        activeTrack.id,
        draftUnits.map((u) => ({
          id: u.id || undefined,
          moduleTitle: u.moduleTitle,
          title: u.title,
          estimatedMinutes: u.estimatedMinutes,
          learningObjectives: u.learningObjectives,
          searchQueries: u.searchQueries,
        }))
      );
      if (updated) {
        setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        if (!updated.units.some((u) => u.id === selectedUnitId)) {
          setSelectedUnitId(updated.units[0]?.id || null);
        }
      }
      setEditingOutline(false);
      toast.success('Outline saved');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save outline');
    } finally {
      setSavingOutline(false);
    }
  }

  async function handleDeepDive(mode: DeepDiveMode, e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!selectedUnitId || streaming) return;
    if (mode === 'custom' && !customDeepPrompt.trim()) return;

    setDeepDiveLoadingMode(mode);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      const res = await api.addLessonDeepDive(token, selectedUnitId, {
        mode,
        customPrompt: mode === 'custom' ? customDeepPrompt.trim() : undefined,
      });
      setDeepDives(res.deepDives);
      if (mode === 'custom') setCustomDeepPrompt('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to expand lesson');
    } finally {
      setDeepDiveLoadingMode(null);
    }
  }

  async function handleCompleteUnit(skipAnswers = false) {
    if (!selectedUnitId || !activeTrack) return;
    setSubmittingComplete(true);

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const hasQuestions = microCheck.items.length > 0 && !microCheck.completed && !skipAnswers;
      const answersPayload = hasQuestions
        ? microCheck.items.map((_, idx) => selectedAnswers[idx] ?? -1)
        : undefined;

      const res = await api.completeLessonUnit(token, selectedUnitId, answersPayload);

      setMicroCheck((prev) => ({
        completed: true,
        score: res.microCheckScore,
        items:
          res.results.length > 0
            ? res.results.map((r) => ({
                index: r.questionIndex,
                question: r.question,
                options: r.options,
                conceptTag: r.conceptTag,
                selectedAnswer: r.selectedAnswer,
                correctAnswer: r.correctAnswer,
                isCorrect: r.isCorrect,
                explanation: r.explanation,
              }))
            : prev.items,
      }));

      setTracks((prev) =>
        prev.map((tr) =>
          tr.id === activeTrack.id
            ? {
                ...tr,
                units: tr.units.map((u) =>
                  u.id === selectedUnitId
                    ? { ...u, completed: true, microCheckScore: res.microCheckScore }
                    : u
                ),
              }
            : tr
        )
      );

      if (res.microCheckScore !== null) {
        toast.success(`Part completed (${res.microCheckScore}% on quick check)`);
      } else {
        toast.success('Part marked completed');
      }

      if (res.results.length === 0 && res.nextUnitId) {
        setSelectedUnitId(res.nextUnitId);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update progress');
    } finally {
      setSubmittingComplete(false);
    }
  }

  async function handleAskDoubt(e: React.FormEvent) {
    e.preventDefault();
    const q = doubtInput.trim();
    if (!q || !selectedUnitId) return;

    setAskingDoubt(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const history = doubtMessages.slice(-3).flatMap((m) => [
        { role: 'user' as const, content: m.question },
        { role: 'assistant' as const, content: m.answer },
      ]);

      const res = await api.askLessonDoubt(token, selectedUnitId, {
        question: q,
        history: history.length > 0 ? history : undefined,
      });

      setDoubtMessages((prev) => [
        ...prev,
        {
          id: `dbt_${Date.now()}`,
          question: q,
          answer: res.answer,
          sources: res.sources || [],
        },
      ]);
      setDoubtInput('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to answer doubt');
    } finally {
      setAskingDoubt(false);
    }
  }

  if (loadingTracks) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // ── View 1: Curriculum Builder (Syllabus / Topic / Materials / Hybrid) ──
  if (showBuilder || !activeTrack) {
    return (
      <div className="max-w-2xl space-y-5 pt-2">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold">Step-by-Step Teaching Plan</h3>
            <p className="text-xs text-muted-foreground">
              Enter a topic or paste a syllabus to break coursework into guided lesson parts.
            </p>
          </div>
          {tracks.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setShowBuilder(false)}>
              Back to Lessons
            </Button>
          )}
        </div>

        <Card className="border-border p-5">
          <form onSubmit={handleCreateBlueprint} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium block">Start From</label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'TOPIC', label: 'Topic of Interest' },
                    { id: 'SYLLABUS', label: 'Paste Syllabus' },
                    { id: 'MATERIALS', label: `Course Materials (${readyMaterialsCount})` },
                    { id: 'HYBRID', label: 'Syllabus + Notes' },
                  ] as const
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    type="button"
                    size="sm"
                    variant={sourceType === opt.id ? 'default' : 'outline'}
                    onClick={() => setSourceType(opt.id)}
                    disabled={creatingBlueprint}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="teaching-level" className="text-xs font-medium block">
                Teaching Depth
              </label>
              <select
                id="teaching-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as TeachingLevel)}
                disabled={creatingBlueprint}
                className="h-9 w-full max-w-xs rounded-md border border-input bg-background px-3 text-xs text-foreground"
              >
                <option value="BEGINNER">Beginner — First principles & intuitive examples</option>
                <option value="INTERMEDIATE">Intermediate — Balanced theory & examples</option>
                <option value="ADVANCED">Advanced — Rigorous mechanics & edge cases</option>
                <option value="EXAM_PREP">Exam Prep — High-yield concepts & problem traps</option>
              </select>
            </div>

            {(sourceType === 'TOPIC' || sourceType === 'HYBRID') && (
              <div className="space-y-1.5">
                <label htmlFor="topic-input" className="text-xs font-medium block">
                  Topic or Goal {sourceType === 'TOPIC' && '*'}
                </label>
                <Input
                  id="topic-input"
                  placeholder="e.g. Memory Management, Paging, and Virtual Memory"
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  maxLength={500}
                  disabled={creatingBlueprint}
                  required={sourceType === 'TOPIC'}
                  className="text-sm"
                />
              </div>
            )}

            {(sourceType === 'SYLLABUS' || sourceType === 'HYBRID') && (
              <div className="space-y-1.5">
                <label htmlFor="syllabus-input" className="text-xs font-medium block">
                  Syllabus / Module List {sourceType === 'SYLLABUS' && '*'}
                </label>
                <Textarea
                  id="syllabus-input"
                  placeholder="Paste syllabus units, chapter headings, or weekly topics here..."
                  value={syllabusInput}
                  onChange={(e) => setSyllabusInput(e.target.value)}
                  rows={6}
                  maxLength={25000}
                  disabled={creatingBlueprint}
                  required={sourceType === 'SYLLABUS'}
                  className="text-sm"
                />
              </div>
            )}

            {(sourceType === 'MATERIALS' || sourceType === 'HYBRID') && readyMaterialsCount === 0 && (
              <p className="text-xs text-muted-foreground">
                No READY materials found yet — upload or write notes in the Materials tab first, or use Topic / Syllabus mode.
              </p>
            )}

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                disabled={
                  creatingBlueprint ||
                  (sourceType === 'TOPIC' && !topicInput.trim()) ||
                  (sourceType === 'SYLLABUS' && !syllabusInput.trim()) ||
                  (sourceType === 'MATERIALS' && readyMaterialsCount === 0)
                }
                className="gap-2"
              >
                {creatingBlueprint ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Building Outline...
                  </>
                ) : (
                  <>
                    <BookOpen className="h-4 w-4" />
                    Build Teaching Outline
                  </>
                )}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  // ── View 2: Guided Classroom (Left Outline + Right Lesson Stream) ──
  const totalParts = activeTrack.units.length;
  const completedParts = activeTrack.units.filter((u) => u.completed).length;
  const progressPct = totalParts > 0 ? Math.round((completedParts / totalParts) * 100) : 0;
  const activeIndex = activeTrack.units.findIndex((u) => u.id === activeUnitSummary?.id);
  const prevUnit =
    activeIndex > 0 ? activeTrack.units[activeIndex - 1]! : null;
  const nextUnit =
    activeIndex >= 0 && activeIndex < activeTrack.units.length - 1
      ? activeTrack.units[activeIndex + 1]!
      : null;

  return (
    <div className="space-y-4 pt-2">
      {/* Top Track Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {tracks.length > 1 ? (
              <select
                value={activeTrack.id}
                onChange={(e) => {
                  const nextTrack = tracks.find((t) => t.id === e.target.value);
                  setSelectedTrackId(e.target.value);
                  setSelectedUnitId(nextTrack?.units[0]?.id || null);
                  setEditingOutline(false);
                }}
                className="h-8 rounded border border-input bg-background px-2 text-sm font-semibold"
              >
                {tracks.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.title}
                  </option>
                ))}
              </select>
            ) : (
              <h2 className="text-base font-bold">{activeTrack.title}</h2>
            )}
            <Badge variant="outline" className="text-[11px]">
              {activeTrack.level.replace('_', ' ')}
            </Badge>
          </div>
          {activeTrack.overview && (
            <p className="text-xs text-muted-foreground">{activeTrack.overview}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowBuilder(true)}
            className="gap-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            New Track
          </Button>
          {canModifyTrack && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDeleteTrack}
              className="text-xs text-muted-foreground hover:text-destructive"
              aria-label="Delete learning track"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Full-Width Single-Column Classroom Layout (No empty side-column space) */}
      <div className="space-y-4">
        {/* Compact Collapsible Curriculum Parts Bar */}
        <Card className="border-border p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <p className="text-xs font-semibold">Curriculum Parts</p>
                <p className="text-[11px] text-muted-foreground">
                  {completedParts} / {totalParts} completed ({progressPct}%)
                  {!outlineOpen && activeUnitSummary
                    ? ` • Current: ${activeIndex + 1}. ${activeUnitSummary.title}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {canModifyTrack && !editingOutline && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    setOutlineOpen(true);
                    startEditingOutline();
                  }}
                >
                  <Edit2 className="h-3 w-3" />
                  Edit
                </Button>
              )}
              {!editingOutline && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => setOutlineOpen((v) => !v)}
                >
                  {outlineOpen ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Hide Parts
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Show Parts
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>

          <div className="h-1.5 w-full rounded bg-secondary overflow-hidden">
            <div
              className="h-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {editingOutline ? (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                {draftUnits.map((du, i) => (
                  <div key={`${du.id}-${i}`} className="rounded border border-border p-2 space-y-1.5">
                    <Input
                      value={du.moduleTitle}
                      onChange={(e) =>
                        setDraftUnits((prev) =>
                          prev.map((x, idx) => (idx === i ? { ...x, moduleTitle: e.target.value } : x))
                        )
                      }
                      placeholder="Module"
                      className="h-7 text-[11px]"
                    />
                    <Input
                      value={du.title}
                      onChange={(e) =>
                        setDraftUnits((prev) =>
                          prev.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x))
                        )
                      }
                      placeholder="Part title"
                      className="h-8 text-xs"
                    />
                    <div className="flex items-center justify-between">
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-6 w-6"
                          disabled={i === 0}
                          onClick={() => moveDraftUnit(i, -1)}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-6 w-6"
                          disabled={i === draftUnits.length - 1}
                          onClick={() => moveDraftUnit(i, 1)}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px] text-destructive"
                        disabled={draftUnits.length <= 1}
                        onClick={() =>
                          setDraftUnits((prev) => prev.filter((_, idx) => idx !== i))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-border pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  placeholder="Module name"
                  value={newPartModule}
                  onChange={(e) => setNewPartModule(e.target.value)}
                  className="h-8 text-xs"
                />
                <div className="flex gap-1.5">
                  <Input
                    placeholder="Add another part..."
                    value={newPartTitle}
                    onChange={(e) => setNewPartTitle(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={addDraftPart}>
                    Add
                  </Button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingOutline(false)}
                  disabled={savingOutline}
                >
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={saveOutline} disabled={savingOutline}>
                  {savingOutline ? 'Saving...' : 'Save Outline'}
                </Button>
              </div>
            </div>
          ) : outlineOpen ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {activeTrack.units.map((u, idx) => {
                const isSelected = u.id === activeUnitSummary?.id;

                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUnitId(u.id)}
                    className={`w-full text-left rounded-md px-2.5 py-2 text-xs flex items-start gap-2 border ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-foreground font-medium'
                        : 'border-border/60 hover:bg-muted/60 text-foreground/85'
                    }`}
                  >
                    {u.completed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate leading-snug">
                        {idx + 1}. {u.title}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {u.moduleTitle} • {u.estimatedMinutes}m
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </Card>

        {/* Full-Width Lesson Reader */}
        <div className="space-y-4">
          {activeUnitSummary && (
            <>
              <Card className="border-border p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-border pb-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                      <span>{activeUnitSummary.moduleTitle}</span>
                      <span>•</span>
                      <span>
                        Part {activeIndex + 1} of {totalParts}
                      </span>
                      <span>•</span>
                      <span>~{activeUnitSummary.estimatedMinutes} min</span>
                    </div>
                    <h3 className="text-lg font-bold">{activeUnitSummary.title}</h3>
                    {activeUnitSummary.learningObjectives.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Focus: {activeUnitSummary.learningObjectives.join(' • ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className="text-[11px]">
                      {grounded ? 'Notes + Curriculum' : 'Curriculum'}
                    </Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={streaming}
                      onClick={() => startLessonStream(activeUnitSummary.id, true)}
                      className="h-8 gap-1 text-xs"
                    >
                      <RefreshCw className={`h-3 w-3 ${streaming ? 'animate-spin' : ''}`} />
                      Regenerate
                    </Button>
                  </div>
                </div>

                {streamStatus && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>{streamStatus}</span>
                  </div>
                )}

                {lessonMarkdown ? (
                  <Markdown content={lessonMarkdown} className="text-sm" />
                ) : !streaming ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Ready to generate step-by-step instruction for this part.
                    </p>
                    <Button
                      size="sm"
                      onClick={() => startLessonStream(activeUnitSummary.id, false)}
                    >
                      Start Teaching This Part
                    </Button>
                  </div>
                ) : null}

                {/* Citations Toggle */}
                {citations.length > 0 && (
                  <div className="pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => setShowCitations((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>{citations.length} source excerpts referenced</span>
                      {showCitations ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                    {showCitations && (
                      <div className="mt-2 space-y-2 border-l-2 border-border pl-3">
                        {citations.map((c, idx) => {
                          const resolvedMaterialId =
                            c.materialId ||
                            materials.find((m) => m.name === c.materialName)?.id;
                          return (
                            <div key={idx} className="text-xs space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium text-foreground">{c.materialName}</p>
                                {resolvedMaterialId && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReaderTarget({
                                        materialId: resolvedMaterialId,
                                        materialName: c.materialName,
                                        snippet: c.snippet,
                                      })
                                    }
                                    className="text-[11px] text-primary hover:underline"
                                  >
                                    Open in reader
                                  </button>
                                )}
                              </div>
                              <p className="text-muted-foreground">&ldquo;{c.snippet}&rdquo;</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Focused Branch Actions */}
                {lessonMarkdown && !streaming && (
                  <div className="pt-3 border-t border-border space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground mr-1">Explore further:</span>
                      {(
                        [
                          { id: 'deeper', label: 'Go Deeper' },
                          { id: 'simplify', label: 'Simplify' },
                          { id: 'example', label: 'Another Example' },
                        ] as const
                      ).map((btn) => (
                        <Button
                          key={btn.id}
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={deepDiveLoadingMode !== null}
                          onClick={() => handleDeepDive(btn.id)}
                          className="h-7 text-xs"
                        >
                          {deepDiveLoadingMode === btn.id ? 'Loading...' : btn.label}
                        </Button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => handleDeepDive('custom', e)}
                      className="flex gap-2"
                    >
                      <Input
                        placeholder="Request a specific expansion (e.g., show Python implementation or step-by-step proof)..."
                        value={customDeepPrompt}
                        onChange={(e) => setCustomDeepPrompt(e.target.value)}
                        disabled={deepDiveLoadingMode !== null}
                        maxLength={500}
                        className="h-8 text-xs"
                      />
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        disabled={deepDiveLoadingMode !== null || !customDeepPrompt.trim()}
                        className="h-8 text-xs shrink-0"
                      >
                        {deepDiveLoadingMode === 'custom' ? 'Expanding...' : 'Expand'}
                      </Button>
                    </form>

                    {deepDives.length > 0 && (
                      <div className="space-y-2.5 pt-1">
                        {deepDives.map((dd) => (
                          <div
                            key={dd.id}
                            className="rounded-md border border-border bg-muted/30 p-3.5 space-y-1.5"
                          >
                            <div className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
                              <span className="uppercase">{dd.mode}</span>
                              {dd.prompt && <span>— {dd.prompt}</span>}
                            </div>
                            <Markdown content={dd.contentMarkdown} className="text-sm" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>

              {/* Quick Check & Progress Completion */}
              {lessonMarkdown && !streaming && (
                <Card className="border-border p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="h-4 w-4 text-primary" />
                      <h4 className="text-sm font-semibold">Quick Check</h4>
                    </div>
                    {microCheck.completed && (
                      <Badge variant="outline" className="text-xs">
                        {microCheck.score !== null ? `Completed • ${microCheck.score}%` : 'Completed'}
                      </Badge>
                    )}
                  </div>

                  {microCheck.items.length > 0 ? (
                    <div className="space-y-4">
                      {microCheck.items.map((q, qIdx) => (
                        <div key={qIdx} className="space-y-2 border-b border-border pb-3 last:border-b-0 last:pb-0">
                          <p className="text-xs font-medium">
                            {qIdx + 1}. {q.question}
                          </p>
                          <div className="space-y-1.5">
                            {q.options.map((opt, optIdx) => {
                              const chosen = microCheck.completed
                                ? q.selectedAnswer === optIdx
                                : selectedAnswers[qIdx] === optIdx;
                              const isRightOption = microCheck.completed && q.correctAnswer === optIdx;

                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={microCheck.completed || submittingComplete}
                                  onClick={() =>
                                    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                  }
                                  className={`w-full text-left rounded border px-3 py-1.5 text-xs ${
                                    isRightOption
                                      ? 'border-emerald-500 bg-emerald-500/10'
                                      : chosen && microCheck.completed && !q.isCorrect
                                      ? 'border-destructive bg-destructive/10'
                                      : chosen
                                      ? 'border-primary bg-primary/10'
                                      : 'border-border hover:bg-muted/50'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {microCheck.completed && q.explanation && (
                            <p className="text-[11px] text-muted-foreground">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Mark this part complete when you are ready to proceed.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      {!microCheck.completed && (
                        <>
                          <Button
                            size="sm"
                            disabled={submittingComplete}
                            onClick={() => handleCompleteUnit(false)}
                          >
                            {submittingComplete
                              ? 'Saving...'
                              : microCheck.items.length > 0
                              ? 'Submit Check & Complete Part'
                              : 'Mark Part Complete'}
                          </Button>
                          {microCheck.items.length > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={submittingComplete}
                              onClick={() => handleCompleteUnit(true)}
                              className="text-xs text-muted-foreground"
                            >
                              Skip Check
                            </Button>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {prevUnit && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedUnitId(prevUnit.id)}
                          className="gap-1.5 text-xs"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          <span>Previous: {prevUnit.title}</span>
                        </Button>
                      )}
                      {nextUnit && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedUnitId(nextUnit.id)}
                          className="gap-1.5 text-xs"
                        >
                          <span>Next: {nextUnit.title}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              )}

              {/* Inline Doubt Box Anchored to This Part */}
              <Card className="border-border p-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setDoubtOpen((o) => !o)}
                  className="w-full flex items-center justify-between text-xs font-semibold"
                >
                  <span>Ask a Doubt About This Part</span>
                  {doubtOpen ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>

                {doubtOpen && (
                  <div className="space-y-3 pt-2 border-t border-border">
                    {doubtMessages.length > 0 && (
                      <div className="space-y-3 max-h-80 overflow-y-auto">
                        {doubtMessages.map((m) => (
                          <div key={m.id} className="rounded border border-border p-3 space-y-1.5 text-xs">
                            <p className="font-semibold">You: {m.question}</p>
                            <Markdown content={m.answer} className="text-xs" />
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleAskDoubt} className="flex gap-2 items-start">
                      <Textarea
                        placeholder={`Ask anything unclear about "${activeUnitSummary.title}"...`}
                        value={doubtInput}
                        onChange={(e) => setDoubtInput(e.target.value)}
                        rows={2}
                        maxLength={1000}
                        disabled={askingDoubt}
                        className="text-xs resize-none"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={askingDoubt || !doubtInput.trim()}
                        className="gap-1 shrink-0"
                      >
                        {askingDoubt ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Ask
                      </Button>
                    </form>
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      </div>

      <MaterialReaderDialog
        open={!!readerTarget}
        onOpenChange={(open) => !open && setReaderTarget(null)}
        materialId={readerTarget?.materialId || null}
        materialName={readerTarget?.materialName}
        highlightSnippet={readerTarget?.snippet}
      />
    </div>
  );
}
