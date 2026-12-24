'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface SscQuestionContentProps {
  text: string;
  tone?: 'exam' | 'card';
  className?: string;
}

type ContentSegment =
  | { type: 'text'; value: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

const SEPARATOR_CELL_RE = /^:?-{3,}:?$/;

function splitPipeRow(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed;
  const withoutTrailing = inner.endsWith('|') ? inner.slice(0, -1) : inner;
  return withoutTrailing.split('|').map((cell) => cell.trim());
}

function isSeparatorLine(line: string, expectedCols: number): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  const cells = splitPipeRow(trimmed);
  return cells.length === expectedCols && cells.every((c) => SEPARATOR_CELL_RE.test(c));
}

function parseQuestionContentSegments(text: string): ContentSegment[] {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const segments: ContentSegment[] = [];
  let textBuf: string[] = [];

  const flushText = () => {
    const joined = textBuf.join('\n').trim();
    if (joined) segments.push({ type: 'text', value: joined });
    textBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    const next = lines[i + 1] ?? '';

    if (line.trim().startsWith('|') && line.trim().includes('|') && i + 2 < lines.length) {
      const headers = splitPipeRow(line);
      if (headers.length >= 2 && isSeparatorLine(next, headers.length)) {
        flushText();
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length) {
          const rowLine = (lines[j] ?? '').trim();
          if (!rowLine.startsWith('|')) break;
          const cells = splitPipeRow(rowLine);
          if (cells.length === 0) break;
          const normalized = Array.from(
            { length: headers.length },
            (_, colIdx) => cells[colIdx] ?? '—'
          );
          rows.push(normalized);
          j++;
        }
        if (rows.length > 0) {
          segments.push({ type: 'table', headers, rows });
          i = j;
          continue;
        }
      }
    }

    textBuf.push(line);
    i++;
  }

  flushText();
  return segments;
}

export function SscQuestionContent({
  text,
  tone = 'card',
  className,
}: SscQuestionContentProps) {
  const segments = React.useMemo(() => parseQuestionContentSegments(text), [text]);
  if (segments.length === 0) return null;

  const isExam = tone === 'exam';

  return (
    <div className={cn('space-y-3', className)}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return (
            <div key={idx} className="whitespace-pre-wrap">
              {seg.value}
            </div>
          );
        }

        return (
          <div
            key={idx}
            className={cn(
              'my-2 overflow-x-auto rounded-lg border shadow-2xs',
              isExam
                ? 'border-slate-300 bg-white text-slate-900'
                : 'border-border bg-card/70 text-foreground'
            )}
          >
            <table className="w-full min-w-[280px] border-collapse text-left text-xs sm:text-sm tabular-nums">
              <thead>
                <tr
                  className={cn(
                    'border-b',
                    isExam
                      ? 'border-slate-300 bg-slate-100 text-slate-800'
                      : 'border-border bg-muted/75 text-foreground'
                  )}
                >
                  {seg.headers.map((header, hIdx) => (
                    <th
                      key={hIdx}
                      className={cn(
                        'px-3 py-2 font-semibold align-top border-r last:border-r-0',
                        isExam ? 'border-slate-300' : 'border-border/80'
                      )}
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {seg.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={cn(
                      'border-b last:border-b-0',
                      isExam
                        ? 'border-slate-200 even:bg-slate-50/80'
                        : 'border-border/70 even:bg-muted/30'
                    )}
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={cn(
                          'px-3 py-2 align-top border-r last:border-r-0 font-normal',
                          cIdx === 0 && 'font-medium',
                          isExam
                            ? 'border-slate-200 text-slate-800'
                            : 'border-border/70 text-foreground/95'
                        )}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
