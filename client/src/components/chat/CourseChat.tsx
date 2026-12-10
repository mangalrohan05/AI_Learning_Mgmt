'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { ChatThreadSummary, Material, api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/ui/markdown';
import {
  MessageSquare,
  Send,
  Loader2,
  FileText,
  AlertCircle,
  Layers,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  BookOpen,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { MaterialReaderDialog } from '@/components/materials/MaterialReaderDialog';

type ChatMode = 'strict' | 'tutor';

interface ChatMessage {
  id: string;
  question: string;
  answer: string;
  mode: ChatMode;
  sources: {
    materialId?: string;
    materialName: string;
    snippet: string;
  }[];
  cached?: boolean;
}

interface CourseChatProps {
  courseId: string;
  materials: Material[];
  compact?: boolean;
}

export function CourseChat({ courseId, materials, compact = false }: CourseChatProps) {
  const { getToken } = useAppAuth();
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>('all');
  const [mode, setMode] = useState<ChatMode>('strict');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);

  // Persisted thread state
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [readerTarget, setReaderTarget] = useState<{
    materialId: string;
    materialName: string;
    snippet?: string;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const readyMaterials = materials.filter((m) => m.status === 'READY');
  const hasReadyMaterials = readyMaterials.length > 0;

  const loadThreads = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const list = await api.getChatThreads(token, courseId);
      setThreads(list);
      if (list.length > 0 && !activeThreadId) {
        const latest = list[0]!;
        setActiveThreadId(latest.id);
        setLoadingThread(true);
        const detail = await api.getChatThread(token, courseId, latest.id);
        setMessages(detail.messages);
        setMode(detail.mode);
        setSelectedMaterialId(detail.materialId || 'all');
        setLoadingThread(false);
      }
    } catch {
      // Ignore thread load issues silently; user can still start a fresh chat
      setLoadingThread(false);
    }
  }, [courseId, getToken, activeThreadId]);

  useEffect(() => {
    loadThreads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, loading]);

  async function selectThread(threadId: string) {
    if (!threadId) {
      startNewThread();
      return;
    }
    setActiveThreadId(threadId);
    setLoadingThread(true);
    try {
      const token = await getToken();
      if (!token) return;
      const detail = await api.getChatThread(token, courseId, threadId);
      setMessages(detail.messages);
      setMode(detail.mode);
      setSelectedMaterialId(detail.materialId || 'all');
    } catch (err: any) {
      toast.error(err.message || 'Failed to load conversation');
    } finally {
      setLoadingThread(false);
    }
  }

  function startNewThread() {
    setActiveThreadId(null);
    setMessages([]);
    setExpandedSources({});
  }

  async function handleDeleteCurrentThread() {
    if (!activeThreadId) {
      startNewThread();
      return;
    }
    try {
      const token = await getToken();
      if (!token) return;
      await api.deleteChatThread(token, courseId, activeThreadId);
      const remaining = threads.filter((t) => t.id !== activeThreadId);
      setThreads(remaining);
      if (remaining.length > 0) {
        await selectThread(remaining[0]!.id);
      } else {
        startNewThread();
      }
      toast.success('Conversation deleted');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete conversation');
    }
  }

  function toggleSources(messageId: string) {
    setExpandedSources((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }));
  }

  async function handleSendQuestion(e?: React.FormEvent) {
    if (e) e.preventDefault();

    const trimmed = question.trim();
    if (!trimmed) return;

    if (!hasReadyMaterials) {
      toast.error('No ready materials available to query.');
      return;
    }

    if (trimmed.length > 1000) {
      toast.error('Question is too long (maximum 1000 characters).');
      return;
    }

    setLoading(true);

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const recentHistory = messages.slice(-4).flatMap((m) => [
        { role: 'user' as const, content: m.question.slice(0, 1500) },
        { role: 'assistant' as const, content: m.answer.slice(0, 1500) },
      ]);

      const payload = {
        question: trimmed,
        materialId: selectedMaterialId === 'all' ? undefined : selectedMaterialId,
        threadId: activeThreadId || undefined,
        mode,
        persist: true,
        history: recentHistory.length > 0 ? recentHistory : undefined,
      };

      const response = await api.chatCourse(token, courseId, payload);

      const newMessage: ChatMessage = {
        id: `msg_${Date.now()}`,
        question: trimmed,
        answer: response.answer,
        mode,
        sources: response.sources || [],
        cached: response.cached,
      };

      setMessages((prev) => [...prev, newMessage]);
      setQuestion('');

      if (response.threadId) {
        setActiveThreadId(response.threadId);
        const list = await api.getChatThreads(token, courseId).catch(() => null);
        if (list) setThreads(list);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to get answer. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={compact ? 'flex flex-col gap-2.5 h-full' : 'space-y-4'}>
      {/* Top Controls: Mode Toggle + Material Scope + Persisted Thread Switcher */}
      <div
        className={
          compact
            ? 'flex flex-col gap-2 p-2.5 rounded-xl border border-border bg-muted/35'
            : 'flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-xl border border-border bg-card/60'
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-background/80 p-0.5">
            <button
              type="button"
              onClick={() => setMode('strict')}
              disabled={loading}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                mode === 'strict'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BookOpen className="h-3 w-3" />
              Notes Only
            </button>
            <button
              type="button"
              onClick={() => setMode('tutor')}
              disabled={loading}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                mode === 'tutor'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <GraduationCap className="h-3 w-3" />
              Tutor
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground flex-1 min-w-0">
            <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
            <select
              value={selectedMaterialId}
              onChange={(e) => setSelectedMaterialId(e.target.value)}
              aria-label="Material scope"
              className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground w-full max-w-[180px]"
              disabled={!hasReadyMaterials || loading}
            >
              <option value="all">All materials ({readyMaterials.length})</option>
              {readyMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {threads.length > 0 && (
            <select
              value={activeThreadId || ''}
              onChange={(e) => selectThread(e.target.value)}
              disabled={loading || loadingThread}
              aria-label="Conversation history"
              className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground flex-1 min-w-0 max-w-[190px]"
            >
              <option value="">New chat</option>
              {threads.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.messageCount})
                </option>
              ))}
            </select>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={startNewThread}
            disabled={loading}
            className="h-7 px-2 gap-1 text-xs"
          >
            <Plus className="h-3 w-3" />
            New
          </Button>
          {(activeThreadId || messages.length > 0) && (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleDeleteCurrentThread}
              disabled={loading}
              aria-label="Delete conversation"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Guardrail Notice: No Ready Materials */}
      {!hasReadyMaterials && (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-3 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0 text-primary mt-0.5" />
          <div>
            <p className="font-semibold">No processed materials yet</p>
            <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
              Add files or notes in <strong>Materials</strong>, or use <strong>Learn</strong> for syllabus/topic lessons.
            </p>
          </div>
        </div>
      )}

      {/* Conversation Stream */}
      {loadingThread ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : (
        <div
          className={
            compact
              ? 'space-y-2.5 max-h-[260px] overflow-y-auto pr-1'
              : 'space-y-4'
          }
        >
          {messages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center space-y-2">
              <MessageSquare className="h-6 w-6 text-primary mx-auto" />
              <h3 className="text-sm font-semibold">
                {mode === 'strict'
                  ? 'Ask strictly from your course notes'
                  : 'Learn step-by-step with Tutor Mode'}
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {mode === 'strict'
                  ? 'Hybrid search cites matching passages and page numbers from your materials.'
                  : 'Get intuitive breakdowns, analogies, and saved follow-up conversations.'}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isSourcesOpen = !!expandedSources[msg.id];
              return (
                <Card key={msg.id} className="border-border bg-card/60">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5">
                        <span className="text-xs font-semibold text-primary shrink-0 mt-0.5">
                          You
                        </span>
                        <div className="font-medium text-sm whitespace-pre-wrap">
                          {msg.question}
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {msg.mode === 'tutor' ? 'Tutor' : 'Notes'}
                      </Badge>
                    </div>

                    <div className="flex items-start gap-2.5 pt-2.5 border-t border-border/50">
                      <span className="text-xs font-semibold text-muted-foreground shrink-0 mt-0.5">
                        AI
                      </span>
                      <div className="space-y-2 text-sm min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <Markdown content={msg.answer} className="flex-1 text-sm" />
                          {msg.cached && (
                            <Badge variant="secondary" className="text-[10px] shrink-0">
                              cached
                            </Badge>
                          )}
                        </div>

                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => toggleSources(msg.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>
                                {msg.sources.length}{' '}
                                {msg.sources.length === 1 ? 'source' : 'sources'}
                              </span>
                              {isSourcesOpen ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </button>

                            {isSourcesOpen && (
                              <div className="mt-2 space-y-2 border-l-2 border-border pl-3">
                                {msg.sources.map((s, idx) => {
                                  const resolvedMaterialId =
                                    s.materialId ||
                                    materials.find((m) => m.name === s.materialName)?.id;
                                  return (
                                    <div key={idx} className="text-xs space-y-0.5">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <p className="font-medium text-foreground">
                                          Source {idx + 1}: {s.materialName}
                                        </p>
                                        {resolvedMaterialId && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setReaderTarget({
                                                materialId: resolvedMaterialId,
                                                materialName: s.materialName,
                                                snippet: s.snippet,
                                              })
                                            }
                                            className="text-[11px] text-primary hover:underline"
                                          >
                                            Open in reader
                                          </button>
                                        )}
                                      </div>
                                      <p className="text-muted-foreground italic">
                                        &ldquo;{s.snippet}&rdquo;
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Question Input */}
      <Card className="border-border">
        <CardContent className={compact ? 'p-2.5' : 'p-4'}>
          <form onSubmit={handleSendQuestion} className="space-y-2">
            <div className="relative">
              <Textarea
                placeholder={
                  !hasReadyMaterials
                    ? 'Add and process a material first to ask questions'
                    : mode === 'tutor'
                      ? 'Ask Tutor Mode to explain a concept or follow up...'
                      : 'Ask a factual question grounded in your notes...'
                }
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendQuestion();
                  }
                }}
                disabled={!hasReadyMaterials || loading}
                rows={compact ? 2 : 3}
                maxLength={1000}
                className="resize-none pr-16 text-sm"
              />
              <div className="absolute right-3 bottom-2 text-[11px] text-muted-foreground">
                {question.length}/1000
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                {compact ? 'Saved to course history.' : 'Conversations save automatically so you can revisit them anytime.'}
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={!question.trim() || !hasReadyMaterials || loading}
                className="gap-1.5 min-w-[90px]"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Thinking...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Ask</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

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
