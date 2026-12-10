'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, MaterialReaderChunk, MaterialReaderResponse } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Download, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

interface MaterialReaderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  materialId: string | null;
  materialName?: string;
  highlightSnippet?: string;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

function chunkMatchesSnippet(chunkContent: string, snippet?: string): boolean {
  if (!snippet) return false;
  const cleaned = normalizeText(snippet.replace(/\.{3,}/g, ' '));
  if (cleaned.length < 12) return false;

  const haystack = normalizeText(chunkContent);
  const probe = cleaned.slice(0, Math.min(60, cleaned.length));
  if (haystack.includes(probe)) return true;

  // Fallback: check multi-word phrase overlap
  const words = cleaned.split(' ').filter((w) => w.length > 3);
  if (words.length < 3) return false;
  let hits = 0;
  for (const w of words.slice(0, 10)) {
    if (haystack.includes(w)) hits += 1;
  }
  return hits >= Math.min(4, Math.ceil(words.slice(0, 10).length * 0.6));
}

function formatChunkMeta(meta: MaterialReaderChunk['metadata']): string | null {
  if (!meta) return null;
  const parts: string[] = [];
  if (typeof meta.pageStart === 'number' && typeof meta.pageEnd === 'number') {
    parts.push(
      meta.pageStart === meta.pageEnd
        ? `Page ${meta.pageStart}`
        : `Pages ${meta.pageStart}-${meta.pageEnd}`
    );
  } else if (typeof meta.page === 'number') {
    parts.push(`Page ${meta.page}`);
  }
  if (meta.heading) {
    parts.push(meta.heading);
  }
  return parts.length > 0 ? parts.join(' • ') : null;
}

export function MaterialReaderDialog({
  open,
  onOpenChange,
  materialId,
  materialName,
  highlightSnippet,
}: MaterialReaderDialogProps) {
  const { getToken } = useAppAuth();
  const [reader, setReader] = useState<MaterialReaderResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloading, setDownloading] = useState(false);
  const matchedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !materialId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setSearchQuery('');

    (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('Not authenticated');
        const data = await api.getMaterialReader(token, materialId);
        if (!cancelled) {
          setReader(data);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Failed to load material';
          setError(message);
          setReader(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, materialId, getToken]);

  const matchedChunkIndex = useMemo(() => {
    if (!reader || !highlightSnippet) return null;
    const found = reader.chunks.find((c) => chunkMatchesSnippet(c.content, highlightSnippet));
    return found ? found.chunkIndex : null;
  }, [reader, highlightSnippet]);

  useEffect(() => {
    if (matchedChunkIndex !== null && matchedRef.current) {
      matchedRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [matchedChunkIndex, reader]);

  const filteredChunks = useMemo(() => {
    if (!reader) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reader.chunks;
    return reader.chunks.filter((c) => c.content.toLowerCase().includes(q));
  }, [reader, searchQuery]);

  async function handleDownload() {
    if (!reader) return;
    setDownloading(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      await api.downloadMaterial(token, reader.id, reader.name);
      toast.success(`Downloaded ${reader.name}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div className="space-y-1 min-w-0">
              <DialogTitle className="text-base truncate">
                {reader?.name || materialName || 'Material Reader'}
              </DialogTitle>
              <DialogDescription className="text-xs flex items-center gap-2">
                {reader && (
                  <>
                    <Badge variant="outline" className="text-[10px]">
                      {reader.type}
                    </Badge>
                    <span>
                      {reader.chunks.length} section{reader.chunks.length === 1 ? '' : 's'}
                      {reader.totalChunks > 0
                        ? ` (${reader.indexedChunks}/${reader.totalChunks} indexed)`
                        : ''}
                    </span>
                  </>
                )}
              </DialogDescription>
            </div>
            {reader && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                disabled={downloading}
                onClick={handleDownload}
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Download Original
              </Button>
            )}
          </div>
        </DialogHeader>

        {highlightSnippet && (
          <div className="rounded border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Referenced excerpt: </span>
            &ldquo;{highlightSnippet}&rdquo;
          </div>
        )}

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search inside this material..."
            className="pl-8 h-8 text-xs"
            disabled={loading || !reader}
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[200px]">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading material text...
            </div>
          ) : error ? (
            <div className="p-4 rounded border border-destructive/30 bg-destructive/10 text-xs text-destructive">
              {error}
            </div>
          ) : reader && reader.chunks.length > 0 ? (
            filteredChunks.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No sections match &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              filteredChunks.map((chunk) => {
                const isMatch = matchedChunkIndex === chunk.chunkIndex;
                const metaLabel = formatChunkMeta(chunk.metadata);
                return (
                  <div
                    key={chunk.chunkIndex}
                    ref={isMatch ? matchedRef : undefined}
                    className={`rounded border p-3 text-sm leading-relaxed space-y-1.5 ${
                      isMatch ? 'border-primary bg-muted/50' : 'border-border bg-background'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>
                        Section {chunk.chunkIndex + 1}
                        {metaLabel ? ` — ${metaLabel}` : ''}
                      </span>
                      {isMatch && (
                        <Badge variant="secondary" className="text-[10px]">
                          Cited passage
                        </Badge>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-foreground/95 text-[13px]">
                      {chunk.content}
                    </p>
                  </div>
                );
              })
            )
          ) : reader?.transcript ? (
            <div className="rounded border border-border p-3 bg-background">
              <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-foreground/95">
                {reader.transcript}
              </pre>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No extracted text available for this material yet.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
