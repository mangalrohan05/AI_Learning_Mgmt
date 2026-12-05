'use client';

import React, { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MarkdownProps {
  content: string;
  className?: string;
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const text = preRef.current?.innerText || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="relative my-2">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy code"
        className="absolute right-2 top-2 inline-flex items-center gap-1 rounded border border-border bg-background/90 px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
      >
        {copied ? (
          <>
            <Check className="h-3 w-3 text-emerald-500" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            <span>Copy</span>
          </>
        )}
      </button>
      <pre ref={preRef} className="overflow-x-auto pr-16">
        {children}
      </pre>
    </div>
  );
}

export function Markdown({ content, className }: MarkdownProps) {
  if (!content) return null;

  return (
    <div
      className={cn(
        'prose prose-sm dark:prose-invert max-w-none leading-relaxed break-words text-foreground/90',
        'prose-p:my-1.5 prose-p:leading-relaxed',
        'prose-headings:text-foreground prose-headings:font-bold prose-headings:my-2',
        'prose-h1:text-lg prose-h2:text-base prose-h3:text-sm',
        'prose-ul:my-1.5 prose-ul:pl-4 prose-ul:space-y-1',
        'prose-ol:my-1.5 prose-ol:pl-4 prose-ol:space-y-1',
        'prose-li:my-0',
        'prose-strong:text-foreground prose-strong:font-semibold',
        'prose-blockquote:border-l-2 prose-blockquote:border-primary/60 prose-blockquote:pl-3 prose-blockquote:italic prose-blockquote:text-muted-foreground prose-blockquote:my-2',
        'prose-code:text-primary prose-code:bg-muted/70 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:font-mono prose-code:before:content-none prose-code:after:content-none',
        'prose-pre:bg-muted/50 prose-pre:border prose-pre:border-border prose-pre:rounded-lg prose-pre:p-3 prose-pre:my-0 prose-pre:overflow-x-auto',
        'prose-table:text-xs prose-table:my-2 prose-table:border prose-table:border-border prose-th:border prose-th:border-border prose-th:bg-muted/50 prose-th:p-2 prose-td:border prose-td:border-border prose-td:p-2',
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          a: ({ node, ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline hover:opacity-80 transition-opacity"
            />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
