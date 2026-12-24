import React from 'react';
import { cn } from '@/lib/utils';

interface AtelierBackdropProps {
  variant?: 'hero' | 'workspace' | 'auth';
  className?: string;
}

/**
 * Rich multi-layered SVG academic illustrations & warm atmospheric washes
 * tuned for distinct visual identity in both Light & Dark mode.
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
      {/* Multi-Tone Warm Atmospheric Glows */}
      <div className="absolute -top-28 -left-24 h-[440px] w-[440px] rounded-full bg-emerald-400/24 dark:bg-emerald-500/12 blur-3xl" />
      <div className="absolute top-10 -right-24 h-[420px] w-[420px] rounded-full bg-amber-300/28 dark:bg-amber-400/12 blur-3xl" />
      <div className="absolute -bottom-32 left-1/3 h-[380px] w-[500px] rounded-full bg-teal-300/24 dark:bg-teal-500/10 blur-3xl" />

      {/* Subtle Left Stationery Margin Line */}
      <div className="hidden lg:block absolute inset-y-0 left-8 w-px bg-gradient-to-b from-transparent via-amber-600/20 to-transparent dark:via-amber-400/15" />

      {/* Top-Right Architectural Compass, Astrolabe Rings & Bound Book Sketch */}
      <svg
        viewBox="0 0 480 480"
        fill="none"
        className="animate-atelier-drift absolute -top-12 -right-12 w-[380px] sm:w-[480px] h-[380px] sm:h-[480px] text-emerald-700/28 dark:text-emerald-300/20"
      >
        <circle cx="300" cy="180" r="172" stroke="currentColor" strokeWidth="1.4" strokeDasharray="7 6" />
        <circle cx="300" cy="180" r="124" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="300" cy="180" r="76" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.85" />
        <path
          d="M100 180 H455 M300 5 V355"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.7"
        />
        <path
          d="M170 70 Q300 180 420 295"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="4 5"
        />
        {/* Stylised Open Book Sketch */}
        <path
          d="M248 156 C270 144 289 148 300 163 C311 148 330 144 352 156 V206 C330 195 311 199 300 212 C289 199 270 195 248 206 Z"
          fill="currentColor"
          fillOpacity="0.06"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Orbiting Star & Nodes */}
        <path
          d="M182 288 L186 297 L195 301 L186 305 L182 314 L178 305 L169 301 L178 297 Z"
          fill="currentColor"
          fillOpacity="0.45"
        />
        <circle cx="416" cy="92" r="5" fill="currentColor" fillOpacity="0.55" />
        <circle cx="176" cy="180" r="4" fill="currentColor" fillOpacity="0.45" />
      </svg>

      {/* Bottom-Left Curved Flow Path, Hex Node & Geometric Sparkles */}
      <svg
        viewBox="0 0 440 440"
        fill="none"
        className="absolute -bottom-14 -left-14 w-[340px] sm:w-[440px] h-[340px] sm:h-[440px] text-amber-700/28 dark:text-amber-300/20"
      >
        <path
          d="M20 350 C125 298 180 220 258 204 C328 190 368 122 405 68"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        <path
          d="M40 405 C140 352 220 302 318 286 C368 278 400 236 426 194"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeOpacity="0.75"
        />
        <circle cx="152" cy="256" r="48" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="152" cy="256" r="26" stroke="currentColor" strokeWidth="1.1" strokeDasharray="3 4" />
        {/* Molecular Hexagon Sketch */}
        <polygon
          points="262,186 278,195 278,213 262,222 246,213 246,195"
          fill="currentColor"
          fillOpacity="0.08"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <circle cx="318" cy="286" r="5" fill="currentColor" fillOpacity="0.5" />
        <path d="M98 158 L108 134 L118 158 Z" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.5" />
      </svg>

      {/* Center-Right Subtle Knowledge Prism Motif on Workspace & Hero */}
      {variant !== 'auth' && (
        <svg
          viewBox="0 0 180 180"
          fill="none"
          className="hidden md:block absolute top-1/2 right-10 -translate-y-1/2 w-40 h-40 text-teal-700/18 dark:text-teal-300/14"
        >
          <polygon
            points="90,14 156,52 156,128 90,166 24,128 24,52"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeDasharray="5 5"
          />
          <polygon
            points="90,34 138,118 42,118"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <circle cx="90" cy="90" r="8" fill="currentColor" fillOpacity="0.35" />
        </svg>
      )}
    </div>
  );
}
