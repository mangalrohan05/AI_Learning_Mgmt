'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PaletteStatusBadge } from '@/components/ssc-cgl/PaletteStatusBadge';
import type { SscEnglishFocus, SscSection, SscTestMode, SscTier } from '@/lib/api';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Loader2,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';

interface PreTestInstructionsProps {
  tier: SscTier;
  mode: SscTestMode;
  targetSection?: SscSection;
  englishFocus?: SscEnglishFocus;
  candidateName: string;
  starting: boolean;
  onCancel: () => void;
  onConfirmStart: () => void;
}

const SECTION_LABELS: Record<SscSection, string> = {
  REASONING: 'General Intelligence & Reasoning',
  GENERAL_AWARENESS: 'General Awareness',
  QUANT: 'Quantitative Aptitude',
  ENGLISH: 'English Comprehension',
  COMPUTER: 'Computer Knowledge',
};

export function PreTestInstructions({
  tier,
  mode,
  targetSection,
  englishFocus,
  candidateName,
  starting,
  onCancel,
  onConfirmStart,
}: PreTestInstructionsProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [declared, setDeclared] = useState(false);

  const isTier1 = tier === 'TIER_1';
  const examTitle =
    mode === 'DEST_TYPING'
      ? 'SSC CGL Tier 2 — Section III Module 2: Data Entry Speed Test (DEST)'
      : mode === 'SECTIONAL' && targetSection
        ? `SSC CGL ${isTier1 ? 'Tier 1' : 'Tier 2'} ${
            targetSection === 'ENGLISH' && englishFocus === 'PASSAGE_ONLY'
              ? 'Passage Drill — Comprehension Sets'
              : `Sectional Drill — ${SECTION_LABELS[targetSection]}`
          }`
        : isTier1
          ? 'SSC CGL Tier 1 — Combined Graduate Level Computer Based Exam'
          : 'SSC CGL Tier 2 — Paper-I Computer Based Exam';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#f4f6fa] text-slate-900 overflow-y-auto">
      {/* Classic TCS iON Portal Top Strip */}
      <header className="flex items-center justify-between bg-[#1e3a8a] text-white px-4 sm:px-6 py-3 shadow-sm shrink-0">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">
            SSC CGL Computer Based Examination Simulator
          </p>
          <h1 className="text-sm sm:text-base font-bold leading-snug">{examTitle}</h1>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="hidden sm:inline-flex items-center gap-1.5 bg-white/15 px-3 py-1.5 rounded-md font-medium">
            <UserCheck className="h-3.5 w-3.5" />
            Candidate: {candidateName}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={starting}
            className="text-white hover:bg-white/15 h-8"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            Exit to Hub
          </Button>
        </div>
      </header>

      <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
        {step === 1 ? (
          <div className="bg-white border border-slate-300 rounded-lg shadow-sm p-5 sm:p-7 space-y-5">
            <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Please read the instructions carefully
              </h2>
              <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded">
                Step 1 of 2 · General Instructions
              </span>
            </div>

            <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
              <p className="font-semibold text-slate-900">A. Timer &amp; Submission Rules</p>
              <ol className="list-decimal list-inside space-y-1.5 text-[13.5px]">
                <li>
                  <strong>Unstoppable Fixed Timer:</strong> Once you start the test, the server countdown clock{' '}
                  <strong>cannot be paused or stopped</strong>. Reloading or closing the browser keeps the wall-clock deadline running.
                </li>
                <li>
                  Questions are drawn <strong>randomly across all PYQs</strong> stored in the question bank so every practice attempt tests fresh coverage.
                </li>
                <li>
                  The test automatically submits as soon as the countdown reaches <code className="bg-slate-100 px-1 rounded">00:00:00</code>.
                </li>
              </ol>

              <p className="font-semibold text-slate-900 pt-2">
                B. Question Palette Symbols &amp; Evaluation Rules
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-center gap-3">
                  <PaletteStatusBadge state="not_visited" label="1" size="sm" />
                  <span><strong>Not Visited:</strong> You have not viewed this question yet (0 marks).</span>
                </div>
                <div className="flex items-center gap-3">
                  <PaletteStatusBadge state="not_answered" label="2" size="sm" />
                  <span><strong>Not Answered:</strong> Visited without saving an option (0 marks).</span>
                </div>
                <div className="flex items-center gap-3">
                  <PaletteStatusBadge state="answered" label="3" size="sm" />
                  <span><strong>Answered:</strong> Saved response — <strong>Evaluated</strong> for marks.</span>
                </div>
                <div className="flex items-center gap-3">
                  <PaletteStatusBadge state="marked" label="4" size="sm" />
                  <span>
                    <strong>Marked for Review (No option):</strong> Reminder flag —{' '}
                    <strong className="text-red-700">NOT evaluated</strong>.
                  </span>
                </div>
                <div className="flex items-center gap-3 sm:col-span-2 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                  <PaletteStatusBadge state="answered_marked" label="5" size="sm" />
                  <span>
                    <strong>Answered &amp; Marked for Review:</strong> You selected an option and marked it for review —{' '}
                    <strong className="text-emerald-700">Will BE evaluated</strong> unless cleared.
                  </span>
                </div>
              </div>

              <p className="font-semibold text-slate-900 pt-2 flex items-center gap-2 text-red-700">
                <ShieldAlert className="h-4 w-4" />
                C. Anti-Cheating &amp; Proctoring Policy (Strict Enforcement)
              </p>
              <ul className="list-disc list-inside space-y-1 text-[13.5px] bg-red-50 border border-red-200 rounded-lg p-3.5 text-red-900">
                <li>Exam launches in <strong>Fullscreen Mode</strong> with copy, right-click, and developer tools disabled.</li>
                <li>
                  Switching browser tabs, minimizing, exiting fullscreen, or opening external windows triggers a{' '}
                  <strong>Proctoring Violation Warning</strong>.
                </li>
                <li>
                  You have a strict limit of <strong>2 Warnings</strong> (Warning 1, Warning 2 Final). On the{' '}
                  <strong>3rd violation, the exam auto-submits immediately</strong>.
                </li>
              </ul>
            </div>

            <div className="flex justify-between items-center pt-4 border-t border-slate-200">
              <Button type="button" variant="outline" onClick={onCancel} className="bg-white border-slate-300 text-slate-700">
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => setStep(2)}
                className="bg-[#1d4ed8] hover:bg-[#1e40af] text-white gap-2"
              >
                Next: Exam Pattern &amp; Declaration
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-300 rounded-lg shadow-sm p-5 sm:p-7 space-y-5">
            <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Exam Pattern, Marking Scheme &amp; Candidate Declaration
              </h2>
              <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded">
                Step 2 of 2 · Ready Check
              </span>
            </div>

            {mode === 'DEST_TYPING' ? (
              <div className="rounded-lg border border-slate-200 p-4 text-sm space-y-2 bg-slate-50">
                <p className="font-bold text-slate-900">Tier 2 DEST (Section III Module 2) Rules</p>
                <p>Duration: <strong>15 Minutes</strong> · Target: <strong>~2,000 Key Depressions</strong></p>
                <p>Copy/paste is disabled. Error rate up to <strong>20% (General UR norm)</strong> qualifies.</p>
              </div>
            ) : mode === 'SECTIONAL' && targetSection ? (
              <div className="rounded-lg border border-slate-200 p-4 text-sm space-y-2 bg-slate-50">
                <p className="font-bold text-slate-900">
                  {targetSection === 'ENGLISH' && englishFocus === 'PASSAGE_ONLY'
                    ? 'Comprehension Passage Drill (Linked Set)'
                    : targetSection === 'ENGLISH' && englishFocus === 'STANDALONE_ONLY'
                      ? 'English Grammar & Vocabulary Drill'
                      : `Sectional Quick Drill: ${SECTION_LABELS[targetSection]}`}
                </p>
                <p>
                  Questions:{' '}
                  <strong>
                    {targetSection === 'ENGLISH' && englishFocus === 'PASSAGE_ONLY'
                      ? 5
                      : targetSection === 'COMPUTER'
                        ? 20
                        : 25}
                  </strong>{' '}
                  {targetSection === 'ENGLISH' && englishFocus === 'PASSAGE_ONLY'
                    ? 'linked comprehension questions'
                    : 'random PYQs'}{' '}
                  · Marking: <strong>+{isTier1 ? '2.00' : '3.00'} correct</strong> /{' '}
                  <strong className="text-red-700">-{isTier1 ? '0.50' : '1.00'} wrong</strong>.
                </p>
              </div>
            ) : isTier1 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="border border-slate-300 px-3 py-2 text-left">Part / Section</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Questions</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Marks (+2 / -0.5)</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 px-3 py-2">A. General Intelligence &amp; Reasoning</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">25</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">50</td>
                      <td rowSpan={4} className="border border-slate-300 px-3 py-2 text-center font-bold bg-blue-50/50">
                        60 Minutes<br /><span className="text-[11px] font-normal">(Composite)</span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-2">B. General Awareness</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">25</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">50</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-2">C. Quantitative Aptitude</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">25</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">50</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-2">D. English Comprehension</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">25</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">50</td>
                    </tr>
                    <tr className="bg-slate-100 font-bold">
                      <td className="border border-slate-300 px-3 py-2">Total (Tier 1)</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">100</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">200</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">60 Min</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="border border-slate-300 px-3 py-2 text-left">Session I Section / Module</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Questions</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Marks (+3 / -1)</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">Section Timer</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 px-3 py-2">Sec I: Math (30) + Reasoning (30)</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">60</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">180</td>
                      <td className="border border-slate-300 px-3 py-2 text-center font-semibold">60 Min (Locked)</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-2">Sec II: English (45) + General Awareness (25)</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">70</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">210</td>
                      <td className="border border-slate-300 px-3 py-2 text-center font-semibold">60 Min (Locked)</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-2">Sec III (Mod 1): Computer Knowledge (Qualifying ≥30%)</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">20</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">60 (Qual.)</td>
                      <td className="border border-slate-300 px-3 py-2 text-center font-semibold">15 Min</td>
                    </tr>
                    <tr className="bg-slate-100 font-bold">
                      <td className="border border-slate-300 px-3 py-2">Merit Total (Sec I + Sec II)</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">150 total</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">390 Merit</td>
                      <td className="border border-slate-300 px-3 py-2 text-center">135 Min</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                Once started, the clock cannot be stopped. Leaving fullscreen or switching tabs more than twice automatically submits your exam.
              </p>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={declared}
                onChange={(e) => setDeclared(e.target.checked)}
                data-testid="ssc-declaration-checkbox"
                className="mt-1 h-4 w-4 accent-blue-700"
              />
              <span className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                I have read and understood all instructions, negative marking rules, question palette evaluation statuses, and the 2-warning anti-cheating auto-submit policy.
              </span>
            </label>

            <div className="flex justify-between items-center pt-4 border-t border-slate-200">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                disabled={starting}
                className="bg-white border-slate-300 text-slate-700 gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                type="button"
                disabled={!declared || starting}
                onClick={onConfirmStart}
                data-testid="ssc-begin-test-btn"
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 px-6"
              >
                {starting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Exam...
                  </>
                ) : (
                  <>
                    <Clock className="h-4 w-4" />
                    I am ready to begin
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
