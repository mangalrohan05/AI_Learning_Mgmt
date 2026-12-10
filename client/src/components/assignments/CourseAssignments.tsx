'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, CourseAssignmentItem } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/ui/markdown';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  GitBranch,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';

interface CourseAssignmentsProps {
  courseId: string;
  onStudyReplanned?: () => void;
}

export function CourseAssignments({
  courseId,
  onStudyReplanned,
}: CourseAssignmentsProps) {
  const { getToken } = useAppAuth();
  const [assignments, setAssignments] = useState<CourseAssignmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Auto-generate assignment controls
  const [showGenOptions, setShowGenOptions] = useState(false);
  const [genTopic, setGenTopic] = useState('');
  const [genDifficulty, setGenDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [genType, setGenType] = useState<
    'analytical' | 'problem_solving' | 'case_study' | 'short_answer'
  >('analytical');
  const [generating, setGenerating] = useState(false);

  // Submission state for selected assignment
  const [submissionText, setSubmissionText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resubmittingMode, setResubmittingMode] = useState(false);
  const [showRubric, setShowRubric] = useState(false);
  const [showSubmittedContent, setShowSubmittedContent] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [replanningDays, setReplanningDays] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) return;
      const data = await api.getCourseAssignments(token, courseId);
      setAssignments(data);
      if (data.length > 0) {
        setSelectedId((prev) =>
          prev && data.some((a) => a.id === prev) ? prev : data[0]!.id
        );
      } else {
        setSelectedId(null);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to load assignments');
    } finally {
      setLoading(false);
    }
  }, [courseId, getToken]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedId) || null,
    [assignments, selectedId]
  );

  useEffect(() => {
    setSubmissionText('');
    setSelectedFile(null);
    setResubmittingMode(false);
    setShowSubmittedContent(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [selectedId]);

  async function handleGenerateAssignment(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setGenerating(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const created = await api.generateAssignment(token, courseId, {
        topic: genTopic.trim() || undefined,
        difficulty: genDifficulty,
        assignmentType: genType,
      });

      toast.success('New course assignment generated');
      setGenTopic('');
      setShowGenOptions(false);
      setAssignments((prev) => [created, ...prev]);
      setSelectedId(created.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate assignment');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmitSolution(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAssignment) return;
    if (!submissionText.trim() && !selectedFile) {
      toast.error('Please write your response or attach a PDF, DOCX, or TXT file');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const updated = await api.submitAssignedWork(
        token,
        courseId,
        selectedAssignment.id,
        {
          text: submissionText.trim() || undefined,
          file: selectedFile || undefined,
        }
      );

      setAssignments((prev) =>
        prev.map((a) => (a.id === updated.id ? updated : a))
      );
      setResubmittingMode(false);
      setSubmissionText('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      toast.success(`Strict Evaluation Complete: ${updated.score}/10`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to grade submission');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteAssignment(assignmentId: string) {
    setDeletingId(assignmentId);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await api.deleteAssignment(token, courseId, assignmentId);
      const remaining = assignments.filter((a) => a.id !== assignmentId);
      setAssignments(remaining);
      if (selectedId === assignmentId) {
        setSelectedId(remaining[0]?.id || null);
      }
      toast.success('Assignment deleted');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete assignment');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleReplanFromEvaluation(targetDays: 14 | 30) {
    if (!selectedAssignment) return;
    setReplanningDays(targetDays);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await api.replanStudyFromEvaluation(token, courseId, {
        assignmentId: selectedAssignment.id,
        targetDays,
        pacePreference: 'revision_heavy',
      });
      toast.success(
        `Study plan recalibrated (${targetDays === 14 ? '2-Week' : '1-Month'}) around your weak areas`
      );
      onStudyReplanned?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to replan study schedule');
    } finally {
      setReplanningDays(null);
    }
  }

  const isGraded = Boolean(selectedAssignment?.feedback);
  const showSubmissionEditor =
    Boolean(selectedAssignment) && (!isGraded || resubmittingMode);

  return (
    <div className="space-y-6 pt-2">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Auto-Generated Assignment List + Generator */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Course Assignments</h3>
              <p className="text-xs text-muted-foreground">
                Assigned automatically from notes with strict rubric grading
              </p>
            </div>
            <Button
              size="sm"
              className="gap-1.5 h-8 text-xs shrink-0"
              disabled={generating}
              onClick={() =>
                showGenOptions ? handleGenerateAssignment() : setShowGenOptions(true)
              }
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Generate</span>
            </Button>
          </div>

          {/* Quick Generator Options Drawer */}
          {showGenOptions && (
            <Card className="border-primary/30 bg-card/85 p-4 space-y-3 animate-fade-up">
              <form onSubmit={handleGenerateAssignment} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Generate New Assignment
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGenOptions(false)}
                    className="text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Close
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-medium block mb-1">
                    Topic focus (optional)
                  </label>
                  <Input
                    placeholder="Auto-pick from materials & weak areas"
                    value={genTopic}
                    onChange={(e) => setGenTopic(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-medium block mb-1">
                      Difficulty
                    </label>
                    <select
                      value={genDifficulty}
                      onChange={(e) => setGenDifficulty(e.target.value as any)}
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium block mb-1">
                      Format
                    </label>
                    <select
                      value={genType}
                      onChange={(e) => setGenType(e.target.value as any)}
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="analytical">Analytical</option>
                      <option value="problem_solving">Problem Solving</option>
                      <option value="case_study">Case Study</option>
                      <option value="short_answer">Short Answer</option>
                    </select>
                  </div>
                </div>

                <Button
                  type="submit"
                  size="sm"
                  disabled={generating}
                  className="w-full h-8 text-xs gap-1.5"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Drafting assignment...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Create Assignment Prompt</span>
                    </>
                  )}
                </Button>
              </form>
            </Card>
          )}

          {/* List of Assignments */}
          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : assignments.length === 0 ? (
            <Card className="border-dashed border-border p-6 text-center space-y-3">
              <FileText className="h-7 w-7 text-primary mx-auto" />
              <div className="space-y-1">
                <h4 className="text-xs font-semibold">No assignments yet</h4>
                <p className="text-[11px] text-muted-foreground">
                  Generate an assignment grounded in course notes to test your understanding.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => handleGenerateAssignment()}
                disabled={generating}
                className="gap-1.5 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate First Assignment
              </Button>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {assignments.map((item) => {
                const isSelected = selectedAssignment?.id === item.id;
                const graded = Boolean(item.feedback);
                const scoreVal = typeof item.score === 'number' ? item.score : null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-all space-y-2 ${
                      isSelected
                        ? 'border-primary bg-primary/8 shadow-sm'
                        : 'border-border bg-card/70 hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-foreground line-clamp-2 leading-snug">
                        {item.title}
                      </span>
                      {graded && scoreVal !== null ? (
                        <Badge
                          variant="outline"
                          className={`text-[10px] shrink-0 font-bold ${
                            scoreVal >= 7.5
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : scoreVal >= 5
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {scoreVal}/10
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] shrink-0 border-primary/35 bg-primary/10 text-primary"
                        >
                          Pending
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="capitalize">
                        {item.rubric?.difficulty || 'medium'} ·{' '}
                        {item.rubric?.assignmentType?.replace('_', ' ') || 'analytical'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {item.rubric?.estimatedMinutes || 30}m
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Assignment Prompt, Submission Box & Strict Evaluation + Replan */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedAssignment ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 px-4 text-center">
              <FileText className="h-8 w-8 text-muted-foreground mb-3" />
              <h4 className="text-sm font-semibold">Select or generate an assignment</h4>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                Assignments provide structured prompts generated from course materials and return strict scoring and study replanning.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Assignment Prompt Card */}
              <Card className="border-border bg-card/75 backdrop-blur-sm p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-border/60">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={isGraded ? 'secondary' : 'default'}
                        className="text-[10px]"
                      >
                        {isGraded ? 'Evaluated' : 'Ready to Complete'}
                      </Badge>
                      {selectedAssignment.rubric?.difficulty && (
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {selectedAssignment.rubric.difficulty}
                        </Badge>
                      )}
                      {selectedAssignment.rubric?.estimatedMinutes && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3 text-primary" />
                          ~{selectedAssignment.rubric.estimatedMinutes} min
                        </span>
                      )}
                    </div>
                    <h4 className="text-base font-bold text-foreground">
                      {selectedAssignment.title}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isGraded && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setResubmittingMode((prev) => !prev)}
                      >
                        {resubmittingMode ? 'Cancel Revise' : 'Revise & Resubmit'}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={deletingId === selectedAssignment.id}
                      aria-label="Delete assignment"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteAssignment(selectedAssignment.id)}
                    >
                      {deletingId === selectedAssignment.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                {/* Focus Topic Chips */}
                {selectedAssignment.rubric?.focusTopics &&
                  selectedAssignment.rubric.focusTopics.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground mr-1">
                        Topics tested:
                      </span>
                      {selectedAssignment.rubric.focusTopics.map((topic, i) => (
                        <span
                          key={i}
                          className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-foreground/90"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}

                {/* Assigned Prompt Content */}
                {selectedAssignment.prompt ? (
                  <div className="rounded-xl border border-border/70 bg-muted/25 p-4">
                    <Markdown
                      content={selectedAssignment.prompt}
                      className="text-xs sm:text-sm leading-relaxed"
                    />
                  </div>
                ) : null}

                {/* Expandable Rubric Criteria */}
                {selectedAssignment.rubric?.criteria &&
                  selectedAssignment.rubric.criteria.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowRubric((p) => !p)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                      >
                        <Target className="h-3.5 w-3.5" />
                        <span>
                          {showRubric ? 'Hide grading rubric' : 'View strict grading rubric'}
                        </span>
                        {showRubric ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {showRubric && (
                        <div className="mt-2 rounded-xl border border-border/60 bg-background/70 p-3 space-y-1.5 text-xs">
                          <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                            {selectedAssignment.rubric.criteria.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                          {selectedAssignment.rubric.sampleLengthHint && (
                            <p className="text-[11px] text-primary pt-1 font-medium">
                              Expectation: {selectedAssignment.rubric.sampleLengthHint}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
              </Card>

              {/* Submission Composer (for Assigned work OR Resubmit) */}
              {showSubmissionEditor && (
                <Card className="border-primary/30 bg-card/80 p-5 space-y-3">
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {isGraded ? 'Resubmit Improved Solution' : 'Your Assignment Submission'}
                  </h5>
                  <form onSubmit={handleSubmitSolution} className="space-y-3.5">
                    <Textarea
                      placeholder="Answer each task above thoroughly with clear reasoning, formulas, or examples..."
                      value={submissionText}
                      onChange={(e) => setSubmissionText(e.target.value)}
                      rows={7}
                      className="text-xs leading-relaxed"
                    />

                    <div>
                      <label className="text-xs font-medium text-foreground block mb-1">
                        Or attach a document solution (PDF, DOCX, TXT)
                      </label>
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept=".pdf,.docx,.doc,.txt"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                        className="text-xs w-full file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-primary/10 file:text-primary hover:file:bg-primary/20 text-muted-foreground"
                      />
                      {selectedFile && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                          Attached: {selectedFile.name} (
                          {(selectedFile.size / 1024).toFixed(1)} KB)
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        disabled={submitting || (!submissionText.trim() && !selectedFile)}
                        className="gap-2 h-9 text-xs px-5"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Evaluating strictly...</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>Submit for Strict Grading</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              {/* Strict ("Hard-Score") Evaluation Dashboard + Study Replanning */}
              {isGraded && selectedAssignment.feedback && (
                <div className="space-y-4">
                  <Card className="border-border bg-card/75 backdrop-blur-sm p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-border/60">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={`text-[11px] font-semibold ${
                              (selectedAssignment.score || 0) >= 7.5
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : (selectedAssignment.score || 0) >= 5
                                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                  : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {selectedAssignment.feedback.verdict || 'Strict Rubric Evaluation'}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground">
                            Evaluated{' '}
                            {new Date(
                              selectedAssignment.submittedAt || selectedAssignment.createdAt
                            ).toLocaleDateString()}
                          </span>
                        </div>
                        <h5 className="text-sm font-bold text-foreground">
                          Examiner Evaluation Summary
                        </h5>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-3xl font-black text-primary">
                          {selectedAssignment.score}
                        </span>
                        <span className="text-xs text-muted-foreground"> / 10</span>
                      </div>
                    </div>

                    <Markdown
                      content={selectedAssignment.feedback.summary}
                      className="text-xs sm:text-sm text-foreground/90 leading-relaxed"
                    />

                    {/* Rubric Breakdown Bars */}
                    {selectedAssignment.feedback.rubricBreakdown &&
                      selectedAssignment.feedback.rubricBreakdown.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-border/50">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                            Rubric Score Breakdown
                          </span>
                          <div className="space-y-2">
                            {selectedAssignment.feedback.rubricBreakdown.map((item, idx) => (
                              <div
                                key={idx}
                                className="rounded-xl border border-border/60 bg-background/60 p-2.5 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between font-medium">
                                  <span>{item.criterion}</span>
                                  <span className="text-primary font-bold">
                                    {item.earned} / {item.max}
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                  {item.comment}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    {/* Collapsible Student Submission View */}
                    {selectedAssignment.content && (
                      <div className="pt-2 border-t border-border/50">
                        <button
                          type="button"
                          onClick={() => setShowSubmittedContent((prev) => !prev)}
                          className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                        >
                          {showSubmittedContent ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              <span>Hide Submitted Response</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              <span>View Submitted Response</span>
                            </>
                          )}
                        </button>
                        {showSubmittedContent && (
                          <div className="mt-2 rounded-lg bg-muted/30 p-3 border border-border/40 max-h-56 overflow-y-auto">
                            <pre className="whitespace-pre-wrap font-sans text-xs text-foreground/85 leading-relaxed">
                              {selectedAssignment.content}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </Card>

                  {/* Good At vs Lacking Areas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Card className="border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2.5">
                      <h5 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>What You Did Well</span>
                      </h5>
                      {selectedAssignment.feedback.goodTopics &&
                        selectedAssignment.feedback.goodTopics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {selectedAssignment.feedback.goodTopics.map((t, i) => (
                              <Badge
                                key={i}
                                variant="outline"
                                className="text-[10px] border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              >
                                {t}
                              </Badge>
                            ))}
                          </div>
                        )}
                      <ul className="space-y-1.5 text-xs text-foreground/85 list-disc list-inside">
                        {selectedAssignment.feedback.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </Card>

                    <Card className="border-rose-500/30 bg-rose-500/5 p-4 space-y-2.5">
                      <h5 className="text-xs font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4" />
                        <span>Where You Are Lacking</span>
                      </h5>
                      {selectedAssignment.feedback.weakTopics &&
                        selectedAssignment.feedback.weakTopics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {selectedAssignment.feedback.weakTopics.map((t, i) => (
                              <Badge
                                key={i}
                                variant="outline"
                                className="text-[10px] border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                              >
                                {t}
                              </Badge>
                            ))}
                          </div>
                        )}
                      <ul className="space-y-1.5 text-xs text-foreground/85 list-disc list-inside">
                        {selectedAssignment.feedback.weaknesses.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </Card>
                  </div>

                  {/* Concrete Suggestions */}
                  {selectedAssignment.feedback.suggestions &&
                    selectedAssignment.feedback.suggestions.length > 0 && (
                      <Card className="border-border bg-card/65 p-4 space-y-2">
                        <h5 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <TrendingUp className="h-3.5 w-3.5 text-primary" />
                          <span>How to Improve Next Attempt</span>
                        </h5>
                        <ul className="space-y-1.5 text-xs text-muted-foreground">
                          {selectedAssignment.feedback.suggestions.map((sug, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <ArrowRight className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                              <span>{sug}</span>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    )}

                  {/* Evaluation-Driven Study Replan Action Card */}
                  <Card className="border-primary/35 bg-gradient-to-r from-primary/10 via-card/90 to-amber-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 max-w-xl">
                      <h5 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-primary" />
                        <span>Replan Your Study Around This Evaluation</span>
                      </h5>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Generate an updated study plan &amp; animated flowchart that shifts your study hours toward your weak gaps and trims what you already scored well on.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        disabled={replanningDays !== null}
                        onClick={() => handleReplanFromEvaluation(14)}
                        className="gap-1.5 h-8 text-xs"
                      >
                        {replanningDays === 14 ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CalendarCheck className="h-3.5 w-3.5" />
                        )}
                        <span>Replan (2 Weeks)</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={replanningDays !== null}
                        onClick={() => handleReplanFromEvaluation(30)}
                        className="gap-1.5 h-8 text-xs bg-background/80"
                      >
                        {replanningDays === 30 ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-primary" />
                        )}
                        <span>Replan (1 Month)</span>
                      </Button>
                    </div>
                  </Card>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
