import React from 'react';
import { cn } from '@/lib/utils';

interface AtelierBackdropProps {
  variant?: 'hero' | 'workspace' | 'auth';
  className?: string;
}

/**
 * Crisp decorative SVG contour & warm atmospheric color-wash backdrop.
 * Tuned specifically so light mode feels visibly rich and textured while dark mode stays crisp.
 */
export function AtelierBackdrop({
  variant = 'workspace',
  className,
}: AtelierBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none select-none overflow-hidden',
        variant === 'workspace' || variant === 'auth'
          ? 'fixed inset-0 z-0'
          : 'absolute inset-0 z-0',
        className
      )}
    >
      {/* Visible Multi-Tone Atmospheric Glow Washes */}
      <div className="absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-emerald-400/20 dark:bg-emerald-500/10 blur-3xl" />
      <div className="absolute top-12 -right-24 h-[380px] w-[380px] rounded-full bg-amber-300/25 dark:bg-amber-400/10 blur-3xl" />
      <div className="absolute -bottom-32 left-1/3 h-[360px] w-[460px] rounded-full bg-teal-300/20 dark:bg-teal-500/10 blur-3xl" />

      {/* Top-Right Architectural Compass & Orbital Line Illustration */}
      <svg
        viewBox="0 0 480 480"
        fill="none"
        className="absolute -top-12 -right-12 w-[360px] sm:w-[440px] h-[360px] sm:h-[440px] text-emerald-700/20 dark:text-emerald-300/15"
      >
        <circle cx="300" cy="180" r="165" stroke="currentColor" strokeWidth="1.2" strokeDasharray="6 6" />
        <circle cx="300" cy="180" r="118" stroke="currentColor" strokeWidth="1" />
        <circle cx="300" cy="180" r="70" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.8" />
        <path
          d="M110 180 H450 M300 10 V350"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeOpacity="0.65"
        />
        <path
          d="M175 75 Q300 180 415 290"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeDasharray="3 5"
        />
        {/* Stylised Open Book / Notebook Sketch Motif */}
        <path
          d="M250 158 C272 146 290 150 300 164 C310 150 328 146 350 158 V204 C328 194 310 198 300 210 C290 198 272 194 250 204 Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="184" cy="295" r="5" fill="currentColor" fillOpacity="0.45" />
        <circle cx="416" cy="92" r="4" fill="currentColor" fillOpacity="0.45" />
      </svg>

      {/* Bottom-Left Botanical & Flow Constellation Illustration */}
      <svg
        viewBox="0 0 420 420"
        fill="none"
        className="absolute -bottom-16 -left-16 w-[320px] sm:w-[400px] h-[320px] sm:h-[400px] text-amber-700/20 dark:text-amber-300/15"
      >
        <path
          d="M20 340 C120 290 175 215 250 200 C320 186 355 120 390 70"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeDasharray="6 6"
        />
        <path
          d="M40 390 C135 340 215 295 310 280 C360 272 390 230 415 190"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.7"
        />
        <circle cx="148" cy="252" r="42" stroke="currentColor" strokeWidth="1.1" />
        <circle cx="148" cy="252" r="22" stroke="currentColor" strokeWidth="1" strokeDasharray="3 4" />
        <circle cx="250" cy="200" r="6" fill="currentColor" fillOpacity="0.45" />
        <circle cx="310" cy="280" r="4" fill="currentColor" fillOpacity="0.45" />
      </svg>
    </div>
  );
}
