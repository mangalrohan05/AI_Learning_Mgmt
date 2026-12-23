'use client';

import React from 'react';
import { Check } from 'lucide-react';
import type { SscPaletteState } from '@/lib/api';
import { cn } from '@/lib/utils';

export function PaletteStatusBadge({
  state,
  label,
  size = 'md',
  isCurrent = false,
  className,
}: {
  state: SscPaletteState;
  label: string | number;
  size?: 'sm' | 'md';
  isCurrent?: boolean;
  className?: string;
}) {
  const dims = size === 'sm' ? 'h-7 w-7 text-[11px]' : 'h-9 w-9 text-xs';

  const baseStyles: Record<SscPaletteState, string> = {
    not_visited:
      'bg-slate-200 text-slate-800 border border-slate-400 rounded-md',
    not_answered:
      'bg-red-600 text-white border border-red-700 rounded-t-md rounded-b-xl',
    answered:
      'bg-emerald-600 text-white border border-emerald-700 rounded-t-xl rounded-b-md',
    marked:
      'bg-violet-600 text-white border border-violet-700 rounded-full',
    answered_marked:
      'bg-violet-600 text-white border border-violet-700 rounded-full',
  };

  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center font-bold select-none transition-transform',
        dims,
        baseStyles[state],
        isCurrent && 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white scale-105',
        className
      )}
    >
      {label}
      {state === 'answered_marked' && (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 border border-white text-white shadow-sm"
          aria-hidden="true"
        >
          <Check className="h-2.5 w-2.5 stroke-[3]" />
        </span>
      )}
    </span>
  );
}
