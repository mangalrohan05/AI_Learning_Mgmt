export type SscExportFormat = 'md' | 'txt' | 'csv' | 'html' | 'json';
export type SscShareScope = 'ALL' | 'WRONG_AND_SKIPPED';

export interface SscExportReviewPayload {
  attempt: {
    id: string;
    tier: string;
    mode: string;
    targetSection?: string | null;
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
    examCycle?: string;
    cutoffMarks?: number;
    scaledCutoffMarks?: number | null;
    delta?: number | null;
  } | null;
  sectionBreakdown?: unknown;
  solutions?: {
    questionId: string;
    section: string;
    questionNo: number;
    selectedIdx: number | null;
    correctOptionIndex: number;
    outcome: string;
    marksAwarded: number;
    timeSpentSec: number;
    speedTag: string;
    questionText: string;
    passageId?: string | null;
    passageText?: string | null;
    passagePrompt?: string | null;
    options: string[];
    explanation: string | null;
    examYear: number | null;
    shiftLabel: string | null;
    topicTag: string | null;
  }[];
  destPassage?: {
    title: string;
    text: string;
  } | null;
  destResult?: {
    keyDepressions: number;
    targetDepressions: number;
    grossWpm: number;
    netWpm: number;
    errorPct: number;
    accuracyPct: number;
    qualified: boolean;
  } | null;
  typedText?: string;
}

function sanitizeFileSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'ssc-pyq-assessment';
}

function optionLetter(idx: number | null | undefined): string {
  if (typeof idx !== 'number' || idx < 0 || idx > 3) return 'None';
  return String.fromCharCode(65 + idx);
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

function formatSummaryHeader(review: SscExportReviewPayload, scopeLabel?: string): string[] {
  const { attempt, cutoffBenchmark } = review;
  const submitted = attempt.submittedAt
    ? new Date(attempt.submittedAt).toLocaleString('en-IN')
    : 'Completed';
  const lines = [
    `# ${attempt.title}`,
    `- Tier: ${attempt.tier} | Mode: ${attempt.mode} | Status: ${attempt.status}`,
    `- Submitted: ${submitted}`,
    `- Score: ${attempt.netScore} / ${attempt.maxMarks} (+${attempt.positiveMarks ?? 0} / -${attempt.negativeMarks ?? 0}) | Accuracy: ${attempt.accuracyPct}%`,
  ];
  if (cutoffBenchmark?.scaledCutoffMarks !== undefined && cutoffBenchmark.scaledCutoffMarks !== null) {
    lines.push(
      `- General (UR) Benchmark (${cutoffBenchmark.examCycle || 'Latest'}): ${cutoffBenchmark.scaledCutoffMarks} (Delta: ${
        typeof cutoffBenchmark.delta === 'number'
          ? `${cutoffBenchmark.delta >= 0 ? '+' : ''}${cutoffBenchmark.delta}`
          : 'N/A'
      })`
    );
  }
  if (scopeLabel) {
    lines.push(`- Included Scope: ${scopeLabel}`);
  }
  return lines;
}

/**
 * Builds structured study material content optimized for AI LMS chunking, lessons, and quizzes.
 */
export function buildSscStudyMaterialContent(
  review: SscExportReviewPayload,
  scope: SscShareScope = 'WRONG_AND_SKIPPED'
): string {
  const lines: string[] = [];

  if (review.attempt.mode === 'DEST_TYPING' && review.destResult) {
    lines.push(...formatSummaryHeader(review, 'DEST Typing Assessment'));
    lines.push('', '## DEST Typing Metrics');
    lines.push(`- Net WPM: ${review.destResult.netWpm} | Gross WPM: ${review.destResult.grossWpm}`);
    lines.push(
      `- Key Depressions: ${review.destResult.keyDepressions} / ${review.destResult.targetDepressions}`
    );
    lines.push(`- Error Rate: ${review.destResult.errorPct}% | Accuracy: ${review.destResult.accuracyPct}%`);
    lines.push(`- Result: ${review.destResult.qualified ? 'QUALIFIED' : 'BELOW UR BENCHMARK'}`);
    if (review.destPassage?.text) {
      lines.push('', '## Reference Typing Passage', review.destPassage.text);
    }
    if (review.typedText) {
      lines.push('', '## Candidate Typed Transcript', review.typedText);
    }
    return lines.join('\n');
  }

  const allSolutions = review.solutions || [];
  const filtered =
    scope === 'WRONG_AND_SKIPPED'
      ? allSolutions.filter((s) => s.outcome !== 'CORRECT')
      : allSolutions;
  const items = filtered.length > 0 ? filtered : allSolutions;
  const scopeLabel =
    scope === 'WRONG_AND_SKIPPED' && filtered.length > 0
      ? `Mistake & Skipped Notebook (${items.length} of ${allSolutions.length} questions)`
      : `Full PYQ Paper & Solutions (${items.length} questions)`;

  lines.push(...formatSummaryHeader(review, scopeLabel));

  const sections = Array.isArray(review.sectionBreakdown)
    ? (review.sectionBreakdown as any[])
    : [];
  if (sections.length > 0) {
    lines.push('', '## Section-wise Performance');
    for (const s of sections) {
      lines.push(
        `- ${s.label || s.section}: ${s.netMarks}/${s.maxMarks} | Correct ${s.correct}, Wrong ${s.wrong}, Skipped ${s.unattempted} (${s.accuracyPct}% accuracy)`
      );
    }
  }

  lines.push('', '## Questions, Solutions & Revision Notes');
  let lastPassageId: string | null = null;
  for (const sol of items) {
    const metaBits = [
      sol.section.replace(/_/g, ' '),
      sol.topicTag || null,
      sol.examYear ? `PYQ ${sol.examYear}` : null,
      sol.shiftLabel || null,
      `Outcome: ${sol.outcome}`,
      `Time: ${sol.timeSpentSec}s`,
    ].filter(Boolean);

    lines.push('', `### Q.${sol.questionNo} (${metaBits.join(' | ')})`);
    if (sol.passageText && sol.passageId !== lastPassageId) {
      lastPassageId = sol.passageId || null;
      lines.push('', `**Comprehension Passage:**`, sol.passageText);
    }
    lines.push('', sol.passagePrompt || sol.questionText);
    sol.options.forEach((opt, idx) => {
      lines.push(`(${String.fromCharCode(65 + idx)}) ${opt}`);
    });
    lines.push(
      `Your Choice: ${optionLetter(sol.selectedIdx)} | Official Answer: (${optionLetter(sol.correctOptionIndex)}) ${
        sol.options[sol.correctOptionIndex] || ''
      } | Marks: ${sol.marksAwarded}`
    );
    if (sol.explanation) {
      lines.push(`Solution: ${sol.explanation}`);
    }
  }

  return lines.join('\n');
}

export function formatSscAssessmentDownload(
  review: SscExportReviewPayload,
  format: SscExportFormat
): {
  fileName: string;
  mimeType: string;
  content: string;
} {
  const baseSlug = sanitizeFileSlug(review.attempt.title);

  if (format === 'json') {
    return {
      fileName: `${baseSlug}.json`,
      mimeType: 'application/json; charset=utf-8',
      content: JSON.stringify(review, null, 2),
    };
  }

  if (format === 'csv') {
    const headers = [
      'Q.No',
      'Section',
      'Outcome',
      'Your Choice',
      'Correct Option',
      'Marks Awarded',
      'Time (s)',
      'Speed Tag',
      'Topic',
      'Exam Year',
      'Question',
      'Options (A|B|C|D)',
      'Explanation',
    ];
    const rows = (review.solutions || []).map((s) =>
      [
        s.questionNo,
        s.section,
        s.outcome,
        optionLetter(s.selectedIdx),
        optionLetter(s.correctOptionIndex),
        s.marksAwarded,
        s.timeSpentSec,
        s.speedTag,
        s.topicTag || '',
        s.examYear || '',
        s.passagePrompt ? `${s.passagePrompt} [Passage: ${s.passageText || ''}]` : s.questionText,
        s.options.join(' | '),
        s.explanation || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    return {
      fileName: `${baseSlug}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      content: [headers.map(escapeCsvCell).join(','), ...rows].join('\n'),
    };
  }

  if (format === 'html') {
    const mdBody = buildSscStudyMaterialContent(review, 'ALL');
    const qCards = (review.solutions || [])
      .map((s) => {
        const optsHtml = s.options
          .map(
            (opt, idx) =>
              `<li style="${
                idx === s.correctOptionIndex
                  ? 'color:#047857;font-weight:700;'
                  : idx === s.selectedIdx
                    ? 'color:#b91c1c;'
                    : ''
              }">(${String.fromCharCode(65 + idx)}) ${escapeHtml(opt)}</li>`
          )
          .join('');
        return `<article style="border:1px solid #cbd5e1;border-radius:10px;padding:14px 16px;margin-bottom:14px;background:#fff;">
          <div style="font-size:12px;color:#475569;margin-bottom:6px;">
            <strong>Q.${s.questionNo}</strong> · ${escapeHtml(s.section.replace(/_/g, ' '))}${
              s.topicTag ? ` · ${escapeHtml(s.topicTag)}` : ''
            }${s.examYear ? ` · PYQ ${s.examYear}` : ''} · <strong>${escapeHtml(s.outcome)}</strong> (${
              s.marksAwarded >= 0 ? `+${s.marksAwarded}` : s.marksAwarded
            }, ${s.timeSpentSec}s)
          </div>
          ${
            s.passageText
              ? `<div style="background:#f8fafc;border-left:3px solid #059669;padding:8px 12px;margin-bottom:8px;font-size:13px;white-space:pre-wrap;">${escapeHtml(
                  s.passageText
                )}</div>`
              : ''
          }
          <p style="margin:0 0 8px;font-weight:600;white-space:pre-wrap;">${escapeHtml(
            s.passagePrompt || s.questionText
          )}</p>
          <ul style="margin:0 0 8px;padding-left:18px;list-style:none;">${optsHtml}</ul>
          <div style="font-size:12px;color:#334155;">
            Your choice: <strong>${optionLetter(s.selectedIdx)}</strong> · Official Answer: <strong>${optionLetter(
              s.correctOptionIndex
            )}</strong>
          </div>
          ${
            s.explanation
              ? `<div style="margin-top:8px;padding:8px 10px;background:#f1f5f9;border-radius:6px;font-size:12.5px;white-space:pre-wrap;"><strong>Explanation:</strong> ${escapeHtml(
                  s.explanation
                )}</div>`
              : ''
          }
        </article>`;
      })
      .join('\n');

    const destFallback =
      !review.solutions?.length && mdBody
        ? `<pre style="white-space:pre-wrap;font-family:inherit;background:#fff;padding:16px;border:1px solid #cbd5e1;border-radius:10px;">${escapeHtml(
            mdBody
          )}</pre>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(review.attempt.title)}</title>
</head>
<body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:900px;margin:28px auto;padding:0 16px;color:#0f172a;background:#f8fafc;line-height:1.55;">
  <header style="border-bottom:2px solid #0f766e;padding-bottom:14px;margin-bottom:20px;">
    <h1 style="margin:0 0 6px;font-size:22px;">${escapeHtml(review.attempt.title)}</h1>
    <div style="font-size:13px;color:#475569;">
      Tier: <strong>${escapeHtml(review.attempt.tier)}</strong> · Score: <strong>${
        review.attempt.netScore
      }/${review.attempt.maxMarks}</strong> · Accuracy: <strong>${review.attempt.accuracyPct}%</strong>
    </div>
  </header>
  ${qCards || destFallback}
</body>
</html>`;

    return {
      fileName: `${baseSlug}.html`,
      mimeType: 'text/html; charset=utf-8',
      content: html,
    };
  }

  const content = buildSscStudyMaterialContent(review, 'ALL');
  if (format === 'txt') {
    return {
      fileName: `${baseSlug}.txt`,
      mimeType: 'text/plain; charset=utf-8',
      content: content.replace(/^#+\s*/gm, '').replace(/\*\*/g, ''),
    };
  }

  return {
    fileName: `${baseSlug}.md`,
    mimeType: 'text/markdown; charset=utf-8',
    content,
  };
}
