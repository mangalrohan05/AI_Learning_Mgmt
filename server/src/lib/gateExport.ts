import { renderQuestionTextAsHtml } from './sscTableParser';
import type { GateQuestionTypeValue, GateStreamValue } from './gateConstants';
import type { GateSubjectBreakdown, GateTypeBreakdown } from './gateScoring';

export type GateExportFormat = 'md' | 'txt' | 'csv' | 'html' | 'json';
export type GateShareScope = 'ALL' | 'WRONG_AND_SKIPPED';

export interface GateExportReviewPayload {
  attempt: {
    id: string;
    stream: GateStreamValue;
    mode: string;
    targetSubject?: string | null;
    targetPaperCode?: string | null;
    title: string;
    status: string;
    startedAt: Date | string;
    submittedAt: Date | string | null;
    durationSeconds: number;
    positiveMarks?: number | null;
    negativeMarks?: number | null;
    netScore: number;
    maxMarks: number;
    accuracyPct: number;
    correctCount?: number | null;
    wrongCount?: number | null;
    unattemptedCount?: number | null;
    violationsCount: number;
  };
  cutoffBenchmark?: {
    examYear?: number;
    organizingInstitute?: string;
    generalCutoff?: number;
    obcEwsCutoff?: number;
    scStPwdCutoff?: number;
    iitTargetMarks?: number;
    delta?: number | null;
  } | null;
  subjectBreakdown?: GateSubjectBreakdown[];
  typeBreakdown?: GateTypeBreakdown[];
  solutions?: {
    questionId: string;
    sectionKey: string;
    subject: string;
    topic: string | null;
    questionType: GateQuestionTypeValue;
    marks: number;
    questionNo: number;
    selectedIndices: number[];
    natAnswer: string | null;
    correctOptionIndices: number[];
    natDisplayAnswer: string | null;
    outcome: string;
    marksAwarded: number;
    timeSpentSec: number;
    speedTag: string;
    questionText: string;
    options: string[];
    explanation: string | null;
    examYear: number | null;
    shiftLabel: string | null;
  }[];
}

function sanitizeFileSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'gate-pyq-assessment';
}

function indicesToLetters(indices: number[]): string {
  if (!indices || indices.length === 0) return 'None';
  return indices.map((i) => String.fromCharCode(65 + i)).join(', ');
}

function formatUserAnswer(s: NonNullable<GateExportReviewPayload['solutions']>[number]): string {
  if (s.questionType === 'NAT') return s.natAnswer ? s.natAnswer : 'Unattempted';
  return s.selectedIndices.length > 0 ? indicesToLetters(s.selectedIndices) : 'Unattempted';
}

function formatCorrectAnswer(s: NonNullable<GateExportReviewPayload['solutions']>[number]): string {
  if (s.questionType === 'NAT') return s.natDisplayAnswer || 'N/A';
  return indicesToLetters(s.correctOptionIndices);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  return `"${raw.replace(/"/g, '""')}"`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function selectQuestionsByScope(
  review: GateExportReviewPayload,
  scope: GateShareScope = 'ALL'
) {
  const all = review.solutions || [];
  if (scope === 'WRONG_AND_SKIPPED') {
    const filtered = all.filter((s) => s.outcome !== 'CORRECT');
    return filtered.length > 0 ? filtered : all;
  }
  return all;
}

export function buildGateStudyMaterialContent(
  review: GateExportReviewPayload,
  scope: GateShareScope = 'WRONG_AND_SKIPPED'
): string {
  const a = review.attempt;
  const items = selectQuestionsByScope(review, scope);
  const cutoff = review.cutoffBenchmark;
  const lines: string[] = [];

  lines.push(`# GATE ${a.stream} PYQ Assessment: ${a.title}`);
  lines.push('');
  lines.push(
    `**Stream:** ${a.stream === 'CSE' ? 'GATE CSE / IT (CS)' : 'GATE Data Science & AI (DA)'} | **Mode:** ${a.mode} | **Net Score:** ${a.netScore.toFixed(2)} / ${a.maxMarks} | **Accuracy:** ${a.accuracyPct.toFixed(1)}%`
  );
  if (cutoff?.generalCutoff !== undefined) {
    lines.push(
      `**Official Benchmark (${cutoff.examYear ?? 'Latest'}):** General Cutoff ${cutoff.generalCutoff}/100 | OBC/EWS ${cutoff.obcEwsCutoff}/100 | IIT Target ${cutoff.iitTargetMarks}/100`
    );
  }
  if (a.positiveMarks !== undefined && a.negativeMarks !== undefined) {
    lines.push(
      `**Positive:** +${Number(a.positiveMarks).toFixed(2)} | **Negative (MCQ):** -${Number(a.negativeMarks).toFixed(2)} | **Correct:** ${a.correctCount ?? 0} | **Wrong:** ${a.wrongCount ?? 0}`
    );
  }
  lines.push('');

  if (Array.isArray(review.typeBreakdown) && review.typeBreakdown.length > 0) {
    lines.push('## Performance by Question Type');
    for (const tb of review.typeBreakdown) {
      lines.push(
        `- **${tb.questionType}**: ${tb.netMarks.toFixed(2)} / ${tb.maxMarks} marks (${tb.correct}✓ / ${tb.wrong}✗, ${tb.accuracyPct.toFixed(1)}% accuracy)`
      );
    }
    lines.push('');
  }

  lines.push(
    scope === 'WRONG_AND_SKIPPED'
      ? `## Focus Revision Notebook (${items.length} Incorrect & Unattempted Questions)`
      : `## Complete Question Bank & Worked Solutions (${items.length} Questions)`
  );
  lines.push('');

  for (const s of items) {
    lines.push(
      `### Q${s.questionNo}. [${s.subject} · ${s.questionType} · +${s.marks}${s.examYear ? ` · GATE ${s.examYear}` : ''}] — ${s.outcome} (${s.marksAwarded >= 0 ? `+${s.marksAwarded}` : s.marksAwarded} marks)`
    );
    lines.push('');
    lines.push(s.questionText);
    lines.push('');
    if (s.options && s.options.length > 0) {
      s.options.forEach((opt, i) => {
        const letter = String.fromCharCode(65 + i);
        const isCorrect = s.correctOptionIndices.includes(i);
        const isChosen = s.selectedIndices.includes(i);
        const markers = [isCorrect ? 'Correct Key' : '', isChosen ? 'Your Pick' : '']
          .filter(Boolean)
          .join(', ');
        lines.push(`- **(${letter})** ${opt}${markers ? ` _[${markers}]_` : ''}`);
      });
      lines.push('');
    }
    lines.push(
      `**Your Answer:** ${formatUserAnswer(s)} | **Official Key:** ${formatCorrectAnswer(s)} | **Time Spent:** ${s.timeSpentSec}s`
    );
    if (s.explanation) {
      lines.push('');
      lines.push(`> **Solution & Concept:** ${s.explanation}`);
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}

export function formatGateAssessmentDownload(
  review: GateExportReviewPayload,
  format: GateExportFormat
): {
  content: string;
  mimeType: string;
  fileName: string;
} {
  const slug = sanitizeFileSlug(review.attempt.title);
  const items = review.solutions || [];

  if (format === 'json') {
    return {
      content: JSON.stringify(review, null, 2),
      mimeType: 'application/json; charset=utf-8',
      fileName: `${slug}.json`,
    };
  }

  if (format === 'md') {
    return {
      content: buildGateStudyMaterialContent(review, 'ALL'),
      mimeType: 'text/markdown; charset=utf-8',
      fileName: `${slug}.md`,
    };
  }

  if (format === 'txt') {
    const md = buildGateStudyMaterialContent(review, 'ALL')
      .replace(/^#{1,3}\s+/gm, '')
      .replace(/\*\*/g, '')
      .replace(/_/g, '')
      .replace(/^>\s?/gm, '');
    return {
      content: md,
      mimeType: 'text/plain; charset=utf-8',
      fileName: `${slug}.txt`,
    };
  }

  if (format === 'csv') {
    const headers = [
      'QNo',
      'Stream',
      'Subject',
      'Type',
      'Marks',
      'Year',
      'Shift',
      'Outcome',
      'MarksAwarded',
      'TimeSec',
      'SpeedTag',
      'YourAnswer',
      'OfficialKey',
      'QuestionText',
      'Explanation',
    ];
    const rows = [headers.map((h) => escapeCsvCell(h)).join(',')];
    for (const s of items) {
      rows.push(
        [
          s.questionNo,
          review.attempt.stream,
          s.subject,
          s.questionType,
          s.marks,
          s.examYear ?? '',
          s.shiftLabel ?? '',
          s.outcome,
          s.marksAwarded,
          s.timeSpentSec,
          s.speedTag,
          formatUserAnswer(s),
          formatCorrectAnswer(s),
          s.questionText,
          s.explanation ?? '',
        ]
          .map((cell) => escapeCsvCell(cell))
          .join(',')
      );
    }
    return {
      content: rows.join('\r\n'),
      mimeType: 'text/csv; charset=utf-8',
      fileName: `${slug}.csv`,
    };
  }

  const a = review.attempt;
  const questionBlocks = items
    .map((s) => {
      const optsHtml = (s.options || [])
        .map((opt, idx) => {
          const letter = String.fromCharCode(65 + idx);
          const isCorr = s.correctOptionIndices.includes(idx);
          const isSel = s.selectedIndices.includes(idx);
          const bg = isCorr ? '#ecfdf5' : isSel ? '#fef2f2' : '#ffffff';
          const border = isCorr ? '#10b981' : isSel ? '#f43f5e' : '#e2e8f0';
          return `<div style="padding:6px 10px;border:1px solid ${border};background:${bg};border-radius:6px;margin:4px 0;font-size:13px;">
            <strong>(${letter})</strong> ${escapeHtml(opt)}
            ${isCorr ? ' <span style="color:#047857;font-weight:700;">[Correct]</span>' : ''}
            ${isSel && !isCorr ? ' <span style="color:#be123c;font-weight:700;">[Your Pick]</span>' : ''}
          </div>`;
        })
        .join('');

      return `
        <div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;break-inside:avoid;">
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:8px;">
            <span><strong>Q${s.questionNo}</strong> · ${escapeHtml(s.subject)} · ${s.questionType} (+${s.marks}) ${s.examYear ? `· GATE ${s.examYear}` : ''}</span>
            <span style="font-weight:700;color:${s.outcome === 'CORRECT' ? '#047857' : s.outcome === 'WRONG' ? '#be123c' : '#64748b'};">${escapeHtml(s.outcome)} (${s.marksAwarded >= 0 ? `+${s.marksAwarded}` : s.marksAwarded})</span>
          </div>
          ${renderQuestionTextAsHtml(s.questionText, escapeHtml)}
          ${optsHtml}
          <div style="font-size:12px;color:#334155;margin-top:6px;">
            <strong>Your Answer:</strong> ${escapeHtml(formatUserAnswer(s))} &nbsp;|&nbsp;
            <strong>Official Key:</strong> ${escapeHtml(formatCorrectAnswer(s))} &nbsp;|&nbsp;
            <strong>Time:</strong> ${s.timeSpentSec}s
          </div>
          ${
            s.explanation
              ? `<div style="margin-top:8px;padding:8px 10px;background:#f8fafc;border-left:3px solid #0284c7;font-size:12.5px;color:#334155;white-space:pre-wrap;"><strong>Solution:</strong> ${escapeHtml(s.explanation)}</div>`
              : ''
          }
        </div>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(a.title)} — GATE Assessment Report</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 900px; margin: 28px auto; padding: 0 20px; color: #0f172a; line-height: 1.5; }
    .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0 24px; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
    .val { font-size: 18px; font-weight: 700; margin-top: 2px; }
    @media print { body { margin: 8px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;">
    <div>
      <h1 style="margin:0;font-size:20px;">${escapeHtml(a.title)}</h1>
      <p style="margin:4px 0 0;font-size:12px;color:#475569;">AI LMS Study Atelier · GATE ${a.stream === 'CSE' ? 'CSE / IT' : 'Data Science & AI'} Assessment Report</p>
    </div>
    <button class="no-print" onclick="window.print()" style="padding:7px 14px;background:#0f172a;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Print / Save PDF</button>
  </div>
  <div class="meta">
    <div class="box"><div class="label">Net Score</div><div class="val">${a.netScore.toFixed(2)} / ${a.maxMarks}</div></div>
    <div class="box"><div class="label">Accuracy</div><div class="val">${a.accuracyPct.toFixed(1)}%</div></div>
    <div class="box"><div class="label">Positive / Negative</div><div class="val" style="font-size:14px;">+${Number(a.positiveMarks ?? 0).toFixed(2)} / -${Number(a.negativeMarks ?? 0).toFixed(2)}</div></div>
    <div class="box"><div class="label">Summary</div><div class="val" style="font-size:14px;">${a.correctCount ?? 0}✓ · ${a.wrongCount ?? 0}✗ · ${a.unattemptedCount ?? 0} skipped</div></div>
  </div>
  ${questionBlocks}
</body>
</html>`;

  return {
    content: html,
    mimeType: 'text/html; charset=utf-8',
    fileName: `${slug}.html`,
  };
}
