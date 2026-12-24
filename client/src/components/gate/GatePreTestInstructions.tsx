'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { PaletteStatusBadge } from '@/components/ssc-cgl/PaletteStatusBadge';
import type { GateStream, GateTestMode } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  ShieldAlert,
} from 'lucide-react';

interface GatePreTestInstructionsProps {
  stream: GateStream;
  mode: GateTestMode;
  targetSubject?: string;
  targetPaperCode?: string;
  starting: boolean;
  onStartExam: () => void;
}

export function GatePreTestInstructions({
  stream,
  mode,
  targetSubject,
  targetPaperCode,
  starting,
  onStartExam,
}: GatePreTestInstructionsProps) {
  const [declared, setDeclared] = useState(false);

  const paperLabel =
    stream === 'CSE'
      ? 'GATE Computer Science & Information Technology (CS)'
      : 'GATE Data Science & Artificial Intelligence (DA)';

  const modeTitle =
    mode === 'FULL_MOCK'
      ? 'Full-Length Mock Test (65 Qs · 100 Marks · 180 Minutes)'
      : mode === 'YEAR_PAPER'
        ? `Official Past Paper Shift Mock (${targetPaperCode || stream})`
        : `Focused Subject Drill (${targetSubject || 'Core'})`;

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900 py-8 px-4">
      <div className="max-w-4xl mx-auto bg-white border border-slate-300 rounded-xl shadow-sm overflow-hidden">
        {/* TCS iON Navy Header */}
        <div className="bg-[#1f3b5c] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-white/15 flex items-center justify-center">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight">
                {paperLabel} — Candidate Instructions
              </h1>
              <p className="text-xs text-slate-200">{modeTitle}</p>
            </div>
          </div>
          <Link href="/dashboard/gate">
            <Button
              size="sm"
              variant="secondary"
              className="gap-1.5 bg-white/10 hover:bg-white/20 text-white border-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to GATE Hub
            </Button>
          </Link>
        </div>

        <div className="p-6 sm:p-8 space-y-6 text-sm leading-relaxed">
          {/* Official Pattern & Marking Scheme Table */}
          <div className="space-y-2.5">
            <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-blue-700" />
              1. Official GATE Question Types & Marking Scheme
            </h2>
            <div className="overflow-x-auto rounded-lg border border-slate-300">
              <table className="w-full text-xs sm:text-sm border-collapse text-left">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                    <th className="px-3 py-2 font-semibold border-r border-slate-300">Question Type</th>
                    <th className="px-3 py-2 font-semibold border-r border-slate-300">Input Format</th>
                    <th className="px-3 py-2 font-semibold border-r border-slate-300">1-Mark / 2-Mark Reward</th>
                    <th className="px-3 py-2 font-semibold">Negative Marking</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-200">
                    <td className="px-3 py-2 font-bold border-r border-slate-200">MCQ (Multiple Choice)</td>
                    <td className="px-3 py-2 border-r border-slate-200">4 Radio Options (1 correct)</td>
                    <td className="px-3 py-2 border-r border-slate-200 text-emerald-700 font-semibold">+1 / +2</td>
                    <td className="px-3 py-2 text-rose-700 font-semibold">-1/3 (-0.33) / -2/3 (-0.67)</td>
                  </tr>
                  <tr className="border-b border-slate-200 bg-slate-50/70">
                    <td className="px-3 py-2 font-bold border-r border-slate-200">MSQ (Multiple Select)</td>
                    <td className="px-3 py-2 border-r border-slate-200">4 Checkboxes (1+ correct; all must match)</td>
                    <td className="px-3 py-2 border-r border-slate-200 text-emerald-700 font-semibold">+1 / +2 (no partial)</td>
                    <td className="px-3 py-2 text-emerald-700 font-semibold">No Negative Marking (0)</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold border-r border-slate-200">NAT (Numerical Answer)</td>
                    <td className="px-3 py-2 border-r border-slate-200">On-Screen Virtual Numeric Keypad</td>
                    <td className="px-3 py-2 border-r border-slate-200 text-emerald-700 font-semibold">+1 / +2 (range checked)</td>
                    <td className="px-3 py-2 text-emerald-700 font-semibold">No Negative Marking (0)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Paper Structure & Virtual Calculator */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Clock className="h-4 w-4 text-blue-700" />
                Fixed 180-Minute Composite Clock
              </div>
              <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                <li>
                  <strong>General Aptitude (GA):</strong> 10 Questions (5×1m + 5×2m = 15 Marks).
                </li>
                <li>
                  <strong>Core {stream === 'CSE' ? 'CS' : 'DA'} Section:</strong> 55 Questions
                  (25×1m + 30×2m = 85 Marks).
                </li>
                <li>You may switch freely between General Aptitude and Core sections anytime.</li>
              </ul>
            </div>

            <div className="rounded-lg border border-slate-300 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Calculator className="h-4 w-4 text-emerald-700" />
                Virtual Scientific Calculator & NAT Pad
              </div>
              <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                <li>
                  Physical calculators are strictly disallowed; click{' '}
                  <strong>Calculator</strong> in the top exam bar anytime.
                </li>
                <li>
                  Supports Deg/Rad, trig/hyperbolic, logs, powers, factorial, memory, and
                  direct <strong>Copy to NAT</strong>.
                </li>
              </ul>
            </div>
          </div>

          {/* Question Palette Legend */}
          <div className="rounded-lg border border-slate-300 p-4 space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">
              2. TCS iON Question Palette Status Legend
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-slate-700">
              <div className="flex items-center gap-2.5">
                <PaletteStatusBadge state="not_visited" label="1" size="sm" />
                <span>You have not visited the question yet.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <PaletteStatusBadge state="not_answered" label="2" size="sm" />
                <span>You have not answered the question.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <PaletteStatusBadge state="answered" label="3" size="sm" />
                <span>Answered (will be evaluated).</span>
              </div>
              <div className="flex items-center gap-2.5">
                <PaletteStatusBadge state="marked" label="4" size="sm" />
                <span>Marked for Review ONLY (NOT evaluated).</span>
              </div>
              <div className="flex items-center gap-2.5 sm:col-span-2">
                <PaletteStatusBadge state="answered_marked" label="5" size="sm" />
                <span>
                  Answered &amp; Marked for Review (<strong>IS evaluated</strong> unless cleared).
                </span>
              </div>
            </div>
          </div>

          {/* Anti-Cheat Proctoring Rules */}
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                Zero-Tolerance Proctoring Policy (Max 2 Warnings · 3rd Violation Auto-Submits)
              </div>
              <p>
                Tab switching, window blur, exiting fullscreen, copying text, or opening DevTools
                logs a server-side strike. After 2 warnings, the 3rd infraction immediately submits
                your GATE exam automatically.
              </p>
            </div>
          </div>

          {/* Declaration Checkbox & Launch Button */}
          <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={declared}
                onChange={(e) => setDeclared(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-400 text-blue-700 focus:ring-blue-600"
              />
              <span>
                I have read and understood the GATE {stream === 'CSE' ? 'CSE/IT' : 'DA'} CBT
                marking rules, Virtual Calculator controls, and proctoring conditions.
              </span>
            </label>

            <Button
              type="button"
              size="lg"
              disabled={!declared || starting}
              onClick={onStartExam}
              className="bg-[#1f3b5c] hover:bg-[#162d47] text-white shrink-0 font-semibold gap-2"
            >
              {starting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Initializing GATE Terminal...
                </>
              ) : (
                'I am ready to begin'
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
