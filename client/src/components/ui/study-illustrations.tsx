import React from 'react';
import { cn } from '@/lib/utils';

type SubjectKind = 'science' | 'tech' | 'math' | 'humanities' | 'exam' | 'general';

function detectSubjectKind(title: string): SubjectKind {
  const t = title.toLowerCase();
  if (/(chem|bio|phys|organic|atom|medic|anatomy|ecology|science)/.test(t)) return 'science';
  if (/(code|react|python|java|algo|system|software|ai|ml|machine|data struct|network|computer)/.test(t)) {
    return 'tech';
  }
  if (/(math|calc|algebra|stat|probab|geom|trigo|quant|linear)/.test(t)) return 'math';
  if (/(ssc|cgl|exam|upsc|aptitude|mock|reason|polity|constitution)/.test(t)) return 'exam';
  if (/(hist|econ|market|finan|english|lit|phil|psych|design|art|writing)/.test(t)) {
    return 'humanities';
  }
  return 'general';
}

const SUBJECT_PALETTE: Record<
  SubjectKind,
  { bg: string; accent: string; stroke: string; label: string }
> = {
  science: {
    bg: 'from-emerald-500/18 via-teal-500/10 to-cyan-500/15 dark:from-emerald-500/20 dark:via-teal-900/20 dark:to-slate-900',
    accent: 'text-emerald-700/35 dark:text-emerald-300/30',
    stroke: '#10b981',
    label: 'Sciences',
  },
  tech: {
    bg: 'from-teal-500/18 via-sky-500/10 to-emerald-500/15 dark:from-teal-500/20 dark:via-slate-800/40 dark:to-slate-900',
    accent: 'text-teal-700/35 dark:text-teal-300/30',
    stroke: '#14b8a6',
    label: 'Computing',
  },
  math: {
    bg: 'from-amber-500/18 via-orange-400/10 to-emerald-500/15 dark:from-amber-500/20 dark:via-slate-800/40 dark:to-slate-900',
    accent: 'text-amber-700/35 dark:text-amber-300/30',
    stroke: '#f59e0b',
    label: 'Mathematics',
  },
  humanities: {
    bg: 'from-amber-500/16 via-rose-400/8 to-teal-500/14 dark:from-amber-500/18 dark:via-slate-800/40 dark:to-slate-900',
    accent: 'text-amber-800/35 dark:text-amber-300/30',
    stroke: '#d97706',
    label: 'Liberal Arts',
  },
  exam: {
    bg: 'from-emerald-600/20 via-amber-400/12 to-teal-500/15 dark:from-emerald-600/22 dark:via-slate-800/40 dark:to-slate-900',
    accent: 'text-emerald-800/35 dark:text-emerald-300/30',
    stroke: '#059669',
    label: 'Exam Prep',
  },
  general: {
    bg: 'from-emerald-500/16 via-amber-300/12 to-teal-400/14 dark:from-emerald-500/18 dark:via-slate-800/40 dark:to-slate-900',
    accent: 'text-primary/35',
    stroke: '#10b981',
    label: 'Coursework',
  },
};

/**
 * Illustrated SVG cover header matched dynamically to a course title.
 */
export function CourseSubjectBanner({
  title,
  className,
}: {
  title: string;
  className?: string;
}) {
  const kind = detectSubjectKind(title);
  const theme = SUBJECT_PALETTE[kind];

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative h-20 w-full overflow-hidden border-b border-border/70 bg-gradient-to-br',
        theme.bg,
        className
      )}
    >
      <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
      <svg
        viewBox="0 0 360 88"
        fill="none"
        className={cn('absolute right-0 top-0 h-full w-auto', theme.accent)}
      >
        {kind === 'science' && (
          <g>
            {/* Benzene Hex Ring & Flask */}
            <polygon
              points="260,18 278,28 278,48 260,58 242,48 242,28"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle cx="260" cy="38" r="10" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
            <path
              d="M312 18 H326 M315 18 V32 L302 58 C300 62 303 66 308 66 H330 C335 66 338 62 336 58 L323 32 V18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M306 54 H332" stroke="currentColor" strokeWidth="1.6" strokeDasharray="4 3" />
            <circle cx="205" cy="24" r="16" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="205" cy="24" r="4" fill="currentColor" />
          </g>
        )}

        {kind === 'tech' && (
          <g>
            {/* Circuit Nodes & Code Brackets */}
            <path
              d="M210 24 H245 L260 40 H305 M235 64 H272 L286 48 H332"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="210" cy="24" r="4.5" fill="currentColor" />
            <circle cx="305" cy="40" r="4.5" stroke="currentColor" strokeWidth="2" />
            <circle cx="235" cy="64" r="4" stroke="currentColor" strokeWidth="2" />
            <circle cx="332" cy="48" r="4.5" fill="currentColor" />
            <path
              d="M318 22 L310 30 L318 38 M334 22 L342 30 L334 38"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {kind === 'math' && (
          <g>
            {/* Axes, Parabola & Geometric Triangle */}
            <path d="M215 66 H342 M275 12 V76" stroke="currentColor" strokeWidth="1.4" />
            <path
              d="M225 60 Q275 8 328 58"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <polygon
              points="318,20 344,64 294,64"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeDasharray="4 3"
            />
            <circle cx="275" cy="34" r="4" fill="currentColor" />
          </g>
        )}

        {kind === 'humanities' && (
          <g>
            {/* Classical Arch, Book & Quill */}
            <path
              d="M235 70 V34 C235 20 265 20 265 34 V70 M228 70 H272"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M286 30 C302 22 314 26 320 34 C326 26 338 22 354 30 V66 C338 58 326 62 320 70 C314 62 302 58 286 66 Z"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <circle cx="250" cy="40" r="5" fill="currentColor" fillOpacity="0.55" />
          </g>
        )}

        {(kind === 'exam' || kind === 'general') && (
          <g>
            {/* Target Rings, Compass & Open Folio */}
            <circle cx="315" cy="44" r="28" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 4" />
            <circle cx="315" cy="44" r="16" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="315" cy="44" r="4.5" fill="currentColor" />
            <path
              d="M220 28 C236 20 248 24 254 32 C260 24 272 20 288 28 V62 C272 54 260 58 254 66 C248 58 236 54 220 62 Z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M188 54 L208 22 L214 58 Z" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 3" />
          </g>
        )}
      </svg>
    </div>
  );
}

/**
 * Editorial Desk Illustration for the Landing Hero.
 */
export function HeroStudyDeskArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 380 310"
      fill="none"
      aria-hidden="true"
      className={cn('w-full max-w-[380px] h-auto select-none drop-shadow-sm', className)}
    >
      <defs>
        <linearGradient id="deskCardGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.12" />
        </linearGradient>
      </defs>

      {/* Ambient Orbital Geometry */}
      <circle cx="195" cy="155" r="126" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.5" strokeDasharray="6 6" />
      <circle cx="195" cy="155" r="92" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1.2" />

      {/* Top Floating Citation Chip */}
      <g transform="translate(215 26)">
        <rect x="0" y="0" width="128" height="44" rx="12" fill="url(#deskCardGrad)" stroke="#10b981" strokeOpacity="0.45" strokeWidth="1.4" />
        <circle cx="20" cy="22" r="8" fill="#10b981" fillOpacity="0.25" stroke="#10b981" strokeWidth="1.4" />
        <path d="M17 22 L19.5 24.5 L24 19.5" stroke="#10b981" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="36" y="13" width="70" height="5" rx="2.5" fill="currentColor" fillOpacity="0.45" />
        <rect x="36" y="24" width="48" height="4" rx="2" fill="currentColor" fillOpacity="0.24" />
      </g>

      {/* Left Floating Diagram / Curve Chip */}
      <g transform="translate(18 54)">
        <rect x="0" y="0" width="112" height="68" rx="14" fill="url(#deskCardGrad)" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1.4" />
        <path d="M16 50 Q42 14 96 42" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="52" cy="29" r="4" fill="#f59e0b" />
        <line x1="16" y1="54" x2="96" y2="54" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.2" />
      </g>

      {/* Central Open Study Book */}
      <g transform="translate(65 112)">
        {/* Book Drop Shadow Base */}
        <ellipse cx="128" cy="146" rx="108" ry="12" fill="currentColor" fillOpacity="0.08" />
        {/* Hardcover Spine */}
        <path
          d="M18 32 C18 24 24 20 32 22 L128 36 L224 22 C232 20 238 24 238 32 V128 C238 134 232 138 224 136 L128 122 L32 136 C24 138 18 134 18 128 Z"
          fill="#0f766e"
          fillOpacity="0.16"
          stroke="#0f766e"
          strokeWidth="2"
        />
        {/* Left & Right Pages */}
        <path
          d="M28 24 C66 12 106 18 128 32 V122 C104 110 64 106 28 118 Z"
          fill="hsl(var(--card))"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M228 24 C190 12 150 18 128 32 V122 C152 110 192 106 228 118 Z"
          fill="hsl(var(--card))"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Left Page Notes + Highlight Block */}
        <rect x="44" y="42" width="58" height="6" rx="3" fill="#10b981" fillOpacity="0.48" />
        <rect x="44" y="56" width="66" height="4" rx="2" fill="currentColor" fillOpacity="0.22" />
        <rect x="44" y="66" width="54" height="4" rx="2" fill="currentColor" fillOpacity="0.22" />
        <rect x="44" y="76" width="62" height="4" rx="2" fill="currentColor" fillOpacity="0.22" />
        <rect x="44" y="90" width="42" height="14" rx="4" fill="#f59e0b" fillOpacity="0.2" stroke="#f59e0b" strokeOpacity="0.55" strokeWidth="1" />

        {/* Right Page Diagram + Bars */}
        <rect x="144" y="40" width="64" height="36" rx="6" fill="#10b981" fillOpacity="0.09" stroke="#10b981" strokeOpacity="0.38" strokeWidth="1.2" />
        <rect x="152" y="58" width="8" height="12" rx="2" fill="#10b981" fillOpacity="0.65" />
        <rect x="166" y="50" width="8" height="20" rx="2" fill="#10b981" fillOpacity="0.85" />
        <rect x="180" y="54" width="8" height="16" rx="2" fill="#f59e0b" fillOpacity="0.8" />
        <rect x="194" y="45" width="8" height="25" rx="2" fill="#10b981" />
        <rect x="144" y="84" width="58" height="4" rx="2" fill="currentColor" fillOpacity="0.24" />
        <rect x="144" y="94" width="44" height="4" rx="2" fill="currentColor" fillOpacity="0.24" />

        {/* Bookmark Ribbon */}
        <path d="M122 118 V146 L128 139 L134 146 V118 Z" fill="#f59e0b" fillOpacity="0.85" />
      </g>

      {/* Bottom Right Drafting Compass & Pen Accent */}
      <g transform="translate(274 220)" opacity="0.78">
        <path d="M22 4 L8 50 M22 4 L36 50 M12 32 H32" stroke="#0f766e" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="22" cy="4" r="4" fill="#f59e0b" />
      </g>

      {/* Floating Sparkle Accents */}
      <path d="M338 112 L342 122 L352 126 L342 130 L338 140 L334 130 L324 126 L334 122 Z" fill="#f59e0b" fillOpacity="0.75" />
      <circle cx="48" cy="184" r="5" fill="#10b981" fillOpacity="0.4" />
      <circle cx="316" cy="180" r="3.5" fill="#14b8a6" fillOpacity="0.55" />
    </svg>
  );
}

/**
 * Illustrated Academic Globe & Chart Motif for the Dashboard Welcome Banner.
 */
export function DashboardScholarArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 120"
      fill="none"
      aria-hidden="true"
      className={cn('w-48 h-28 select-none text-primary/35 dark:text-primary/25', className)}
    >
      <circle cx="155" cy="58" r="44" stroke="currentColor" strokeWidth="1.4" strokeDasharray="5 4" />
      <circle cx="155" cy="58" r="28" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1.4" />
      {/* Mini Rising Bars */}
      <rect x="34" y="68" width="12" height="32" rx="3" fill="currentColor" fillOpacity="0.4" />
      <rect x="52" y="54" width="12" height="46" rx="3" fill="currentColor" fillOpacity="0.6" />
      <rect x="70" y="40" width="12" height="60" rx="3" fill="#10b981" fillOpacity="0.7" />
      <rect x="88" y="26" width="12" height="74" rx="3" fill="#f59e0b" fillOpacity="0.65" />
      {/* Trend Curve */}
      <path
        d="M28 62 C52 52 74 36 106 18"
        stroke="#10b981"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="106" cy="18" r="4" fill="#10b981" />
      {/* Stylised Cap Emblem inside Ring */}
      <path
        d="M155 44 L175 53 L155 62 L135 53 Z"
        fill="#10b981"
        fillOpacity="0.25"
        stroke="#10b981"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M143 57 V67 C148 71 162 71 167 67 V57" stroke="#10b981" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Custom SSC CGL Competitive Exam Crest, Stopwatch & OMR Sheet Drawing.
 */
export function SscExamEmblemArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 210 120"
      fill="none"
      aria-hidden="true"
      className={cn('w-44 h-24 select-none', className)}
    >
      {/* Target Rings */}
      <circle cx="148" cy="60" r="44" stroke="#10b981" strokeOpacity="0.25" strokeWidth="1.5" strokeDasharray="4 4" />
      <circle cx="148" cy="60" r="30" stroke="#f59e0b" strokeOpacity="0.38" strokeWidth="1.5" />

      {/* Stopwatch Dial */}
      <rect x="142" y="20" width="12" height="6" rx="2" fill="#f59e0b" fillOpacity="0.7" />
      <circle cx="148" cy="60" r="21" fill="hsl(var(--card))" fillOpacity="0.85" stroke="#10b981" strokeWidth="2" />
      <path d="M148 48 V60 L157 65" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      {/* OMR Bubble Card Sketch */}
      <g transform="translate(20 22)">
        <rect x="0" y="0" width="76" height="78" rx="10" fill="hsl(var(--card))" fillOpacity="0.9" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
        <rect x="10" y="12" width="44" height="5" rx="2.5" fill="#10b981" fillOpacity="0.45" />
        {[28, 42, 56].map((y, row) => (
          <g key={row}>
            {[16, 30, 44, 58].map((x, col) => {
              const filled = (row === 0 && col === 2) || (row === 1 && col === 0) || (row === 2 && col === 1);
              return (
                <circle
                  key={col}
                  cx={x}
                  cy={y}
                  r="4.2"
                  fill={filled ? '#10b981' : 'none'}
                  fillOpacity={filled ? 0.85 : 0}
                  stroke={filled ? '#10b981' : 'currentColor'}
                  strokeOpacity={filled ? 1 : 0.25}
                  strokeWidth="1.3"
                />
              );
            })}
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Sketched Desk Lamp & Stacked Notebooks Drawing for Empty States.
 */
export function EmptyAtelierArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 90"
      fill="none"
      aria-hidden="true"
      className={cn('w-28 h-20 select-none text-muted-foreground', className)}
    >
      {/* Warm Lamp Light Cone */}
      <polygon points="48,28 24,78 72,78" fill="#f59e0b" fillOpacity="0.14" />
      {/* Desk Lamp */}
      <path d="M74 78 H96 M85 78 V44 L62 24" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M40 28 C44 16 62 16 68 28 Z" fill="#10b981" fillOpacity="0.22" stroke="#10b981" strokeWidth="1.8" strokeLinejoin="round" />
      {/* Stacked Books */}
      <rect x="26" y="66" width="38" height="11" rx="3" fill="hsl(var(--card))" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.6" />
      <rect x="30" y="55" width="32" height="11" rx="3" fill="#10b981" fillOpacity="0.14" stroke="#10b981" strokeOpacity="0.55" strokeWidth="1.6" />
      <line x1="16" y1="78" x2="104" y2="78" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
