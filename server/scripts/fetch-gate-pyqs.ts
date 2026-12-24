import crypto from 'crypto';
import fsPromises from 'fs/promises';
import path from 'path';
import dotenv from 'dotenv';
import { prisma } from '../src/lib/prisma';
import { buildMarkdownTable } from '../src/lib/sscTableParser';
import {
  GateQuestionTypeValue,
  GateStreamValue,
  INITIAL_GATE_CUTOFF_SEEDS,
  negativeMarksForQuestion,
} from '../src/lib/gateConstants';
import { GatePoolQuestion } from '../src/lib/gateScoring';

dotenv.config();

const CS_SUBJECT_MAP: Record<string, string> = {
  '11-general-aptitude': 'General Aptitude',
  '12-discrete-mathematics': 'Engineering & Discrete Mathematics',
  '01-digital-logic': 'Digital Logic',
  '02-computer-organization-architecture': 'Computer Organization & Architecture',
  '03-programming-in-c': 'Programming & Data Structures',
  '04-data-structures': 'Programming & Data Structures',
  '05-algorithms': 'Algorithms',
  '06-theory-of-computation': 'Theory of Computation',
  '07-compiler-design': 'Compiler Design',
  '08-operating-systems': 'Operating Systems',
  '09-database-management-systems': 'Databases (DBMS)',
  '10-computer-networks': 'Computer Networks',
};

const DA_SUBJECT_MAP: Record<string, string> = {
  ga: 'General Aptitude',
  prob: 'Probability & Statistics',
  linalg: 'Linear Algebra',
  calc: 'Calculus & Optimization',
  prog: 'Programming, DSA & Algorithms',
  dbms: 'Database Management & Warehousing',
  ml: 'Machine Learning',
  ai: 'Artificial Intelligence',
};

const MOJIBAKE_MAP: [RegExp, string][] = [
  [/â†’/g, '→'],
  [/â†/g, '←'],
  [/â‡’/g, '⇒'],
  [/â‰¤/g, '≤'],
  [/â‰¥/g, '≥'],
  [/â‰ /g, '≠'],
  [/â‰/g, '≠'],
  [/Ã—/g, '×'],
  [/Ã·/g, '÷'],
  [/âˆ’/g, '−'],
  [/â€œ/g, '“'],
  [/â€/g, '”'],
  [/â€™/g, '’'],
  [/â€˜/g, '‘'],
  [/â€”/g, '—'],
  [/â€“/g, '–'],
  [/âˆ‘/g, '∑'],
  [/âˆ«/g, '∫'],
  [/âˆš/g, '√'],
  [/âˆž/g, '∞'],
  [/âˆˆ/g, '∈'],
  [/âŠ†/g, '⊆'],
  [/Î±/g, 'α'],
  [/Î²/g, 'β'],
  [/Î³/g, 'γ'],
  [/Î¸/g, 'θ'],
  [/Î»/g, 'λ'],
  [/Î¼/g, 'μ'],
  [/Ï€/g, 'π'],
  [/Ïƒ/g, 'σ'],
  [/Î©/g, 'Ω'],
  [/Î£/g, 'Σ'],
  [/Î”/g, 'Δ'],
  [/Â²/g, '²'],
  [/Â³/g, '³'],
  [/Â±/g, '±'],
  [/Â/g, ''],
];

function fixMojibakeAndSpace(raw: string): string {
  let s = String(raw || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\u200B-\u200D\uFEFF]/g, '');
  for (const [pat, rep] of MOJIBAKE_MAP) {
    s = s.replace(pat, rep);
  }
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Formats Match-Column blocks commonly seen in GATE PYQs:
 *   Match Column 1 with Column 2:
 *   (p) First In First Out
 *   (q) Lookup Operation
 *   with:
 *   (i) Stacks
 *   (ii) Queues
 * into clean Markdown pipe tables.
 */
function normalizeGateMatchBlocks(text: string): string {
  const m = text.match(
    /^([\s\S]*?(?:Match\s+(?:Column|List|the\s+following)[^\n:]*:?))\n+((?:\([a-zA-Z0-9]+\)\s+[^\n]+\n?){2,6})\s*(?:with\s*:?)\s*\n+((?:\([ivxIVX0-9]+\)\s+[^\n]+\n?){2,6})([\s\S]*)$/i
  );
  if (m) {
    const [, intro = '', leftBlock = '', rightBlock = '', outro = ''] = m;
    const leftLines = leftBlock
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const rightLines = rightBlock
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (leftLines.length >= 2 && leftLines.length === rightLines.length) {
      const table = buildMarkdownTable(
        ['Column I', 'Column II'],
        leftLines.map((l, i) => [l, rightLines[i]!])
      );
      return [intro.trim(), table, outro.trim()].filter(Boolean).join('\n\n');
    }
  }
  return text;
}

function computeGateQuestionHash(
  stream: GateStreamValue,
  questionText: string,
  options: string[],
  natAnswer: string | null
): string {
  const normStem = questionText.trim().toLowerCase().replace(/\s+/g, ' ');
  const normOpts = options.map((o) => o.trim().toLowerCase().replace(/\s+/g, ' ')).join('|');
  return crypto
    .createHash('sha256')
    .update(`${stream}|${normStem}|${normOpts}|${natAnswer || ''}`)
    .digest('hex');
}

function extractCsOptions(rawText: string): { stem: string; options: [string, string, string, string] } | null {
  const txt = rawText.trim();

  // Pattern 1: explicit `(A) ... (B) ... (C) ... (D) ...`
  const p1 = txt.match(
    /(?:Options?\s*:\s*|[\s\n.?])\(A\)\s*(.+?)\s*[;,]?\s*\(B\)\s*(.+?)\s*[;,]?\s*\(C\)\s*(.+?)\s*[;,]?\s*\(D\)\s*(.+?)\.?\s*$/s
  );
  if (p1) {
    const stem = txt
      .slice(0, p1.index!)
      .replace(/\s*Options?\s*:\s*$/i, '')
      .trim();
    const opts = [p1[1]!, p1[2]!, p1[3]!, p1[4]!].map((o) => o.trim().replace(/[;.]$/, '').trim());
    if (validateFourOpts(stem, opts)) {
      return { stem, options: opts as [string, string, string, string] };
    }
  }

  // Pattern 2: `Options: A ...; B ...; C ...; D ...` OR `. A ...; B ...; C ...; D ...` OR `Choose A ...; B...`
  const p2 = txt.match(
    /(?:Options?\s*:\s*|\bChoose\s+|\bSelect\s+|[\n.?:])\s*A(?:\s+|(?=[0-9−\-(]))(.+?)\s*;\s*B(?:\s+|(?=[0-9−\-(]))(.+?)\s*;\s*C(?:\s+|(?=[0-9−\-(]))(.+?)\s*;\s*D(?:\s+|(?=[0-9−\-(]))(.+?)\.?\s*$/s
  );
  if (p2) {
    let stem = txt.slice(0, p2.index!).trim();
    const matchedPrefix = p2[0]!;
    if (/^\s*Options?\s*:/i.test(matchedPrefix)) {
      stem = stem.trim();
    } else if (/^\s*(?:Choose|Select)\b/i.test(matchedPrefix)) {
      stem = `${stem} Choose the correct option:`.trim();
    } else if (/^[.?:]/.test(matchedPrefix.trim())) {
      const punct = matchedPrefix.trim()[0]!;
      if (!stem.endsWith(punct)) stem += punct;
    }
    const opts = [p2[1]!, p2[2]!, p2[3]!, p2[4]!].map((o) => o.trim().replace(/[;.]$/, '').trim());
    if (validateFourOpts(stem, opts)) {
      return { stem, options: opts as [string, string, string, string] };
    }
  }

  // Pattern 3: multi-line `A. ...\nB. ...\nC. ...\nD. ...`
  const p3 = txt.match(/\nA[.)]\s+(.+?)\nB[.)]\s+(.+?)\nC[.)]\s+(.+?)\nD[.)]\s+(.+?)\.?\s*$/s);
  if (p3) {
    const stem = txt.slice(0, p3.index!).trim();
    const opts = [p3[1]!, p3[2]!, p3[3]!, p3[4]!].map((o) => o.trim());
    if (validateFourOpts(stem, opts)) {
      return { stem, options: opts as [string, string, string, string] };
    }
  }

  return null;
}

function validateFourOpts(stem: string, opts: string[]): boolean {
  if (!stem || stem.length < 15 || stem.length > 3500) return false;
  if (opts.length !== 4) return false;
  if (opts.some((o) => !o || o.length > 320)) return false;
  if (new Set(opts.map((o) => o.toLowerCase())).size < 4) return false;
  return true;
}

function isVisualOrConflicted(stem: string, status?: string | null): boolean {
  const lower = stem.toLowerCase();
  if (
    lower.includes('unverified') ||
    lower.includes('forum differs') ||
    lower.includes('omitted') ||
    lower.includes('diagram unavailable')
  ) {
    return true;
  }
  if (
    /\b(?:in the given figure|in the figure below|shown in the figure|following figure|adjacent figure|diagram below|image below)\b/.test(
      lower
    ) &&
    !/\b(?:edge:|edges:|vertices|concentric circles|equivalent|transitions?:|truth table|flowchart|nodes?:)\b/i.test(
      stem
    ) &&
    !String(status || '').toLowerCase().includes('diagram') &&
    !String(status || '').toLowerCase().includes('figure')
  ) {
    return true;
  }
  return false;
}

function parseCsOptionAnswer(
  qType: 'MCQ' | 'MSQ',
  rawAns: string
): number[] | null {
  if (!rawAns) return null;
  if (/\b(?:gfg|forum|discrepancy|no exact|no universally|no listed|mta)\b/i.test(rawAns)) {
    return null;
  }
  if (qType === 'MCQ') {
    const m = rawAns.trim().match(/^([A-D])(?:\s*[:;,.(]|$)/i);
    if (!m) return null;
    return [m[1]!.toUpperCase().charCodeAt(0) - 65];
  }
  // MSQ: strip explanatory tail after colon/paren, parse comma/semicolon-separated letters
  const head = rawAns.split(':')[0]!.split('(')[0]!.trim();
  if (!/^[A-D](?:\s*[,;/]\s*[A-D])*$/i.test(head)) return null;
  const idxs = Array.from(
    new Set(
      head
        .toUpperCase()
        .split(/[,;/]/)
        .map((c) => c.trim().charCodeAt(0) - 65)
        .filter((i) => i >= 0 && i <= 3)
    )
  ).sort((a, b) => a - b);
  return idxs.length >= 1 ? idxs : null;
}

function parseCsNatRange(rawAns: string): { min: number; max: number; display: string } | null {
  if (!rawAns) return null;
  if (/\b(?:mta|no official|marks to all|gfg|forum)\b/i.test(rawAns)) return null;
  const clean = rawAns.split(';')[0]!.split('(')[0]!.trim();
  const rangeMatch = clean.match(/^([+-]?\d+(?:\.\d+)?)\s+(?:to|–|-)\s+([+-]?\d+(?:\.\d+)?)$/i);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a <= b) {
      return { min: a, max: b, display: a === b ? String(a) : `${a} to ${b}` };
    }
  }
  const singleMatch = clean.match(/^([+-]?\d+(?:\.\d+)?)$/);
  if (singleMatch) {
    const n = Number(singleMatch[1]);
    if (Number.isFinite(n)) {
      return { min: n, max: n, display: String(n) };
    }
  }
  return null;
}

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'AI-LMS-GATE-Fetcher/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  console.log('Fetching GATE CSE/IT PYQs from SathiyarajS/gate-pyq...');
  const csQuestionsRaw = await fetchJson<any[]>(
    'https://raw.githubusercontent.com/SathiyarajS/gate-pyq/main/data/questions.json'
  );

  // Also load 2024-2026 clean PDF transcriptions where available (figure-free items have clean separate options)
  const transcriptionMap = new Map<string, { stem: string; options: Record<string, string>; figures: any[] }>();
  for (const paper of ['CS-2024-S1', 'CS-2024-S2', 'CS-2025-S1', 'CS-2025-S2', 'CS-2026-S1', 'CS-2026-S2']) {
    try {
      const tObj = await fetchJson<Record<string, any>>(
        `https://raw.githubusercontent.com/SathiyarajS/gate-pyq/main/data/transcriptions/${paper}.json`
      );
      for (const [qid, item] of Object.entries(tObj)) {
        transcriptionMap.set(qid, item);
      }
    } catch (err: any) {
      console.warn(`Skipped transcription ${paper}: ${err?.message}`);
    }
  }

  const collected: GatePoolQuestion[] = [];

  for (const row of csQuestionsRaw) {
    const qTypeRaw = String(row.question_type || '').toUpperCase();
    if (qTypeRaw !== 'MCQ' && qTypeRaw !== 'MSQ' && qTypeRaw !== 'NAT') continue;
    const qType = qTypeRaw as GateQuestionTypeValue;

    const subject = CS_SUBJECT_MAP[String(row.subject || '')];
    if (!subject) continue;

    const vStatus = String(row.verification_status || '');
    if (vStatus && vStatus !== 'official_key_matched' && vStatus !== 'independently_solved') {
      continue;
    }

    const paperCode = String(row.paper_id || '').trim() || null;
    const yearMatch = paperCode?.match(/(199\d|20[0-2]\d)/);
    const examYear = yearMatch ? Number(yearMatch[1]) : null;
    if (!examYear || examYear < 2000) continue; // Focus on modern structured IIT/IISc GATE syllabus (2000-2026)

    const marks = Number(row.marks) === 2 ? 2 : 1;
    const rawAns = fixMojibakeAndSpace(String(row.official_answer || row.derived_answer || ''));
    const rawSolution = fixMojibakeAndSpace(String(row.solution || ''));
    const explanation = rawSolution.length >= 10 ? rawSolution.slice(0, 1800) : null;
    const tr = transcriptionMap.get(String(row.question_id || ''));

    let cleanStem = '';
    let options: string[] = [];
    let correctOptionIndices: number[] = [];
    let natMin: number | null = null;
    let natMax: number | null = null;
    let natDisplay: string | null = null;

    if (qType === 'NAT') {
      const natRange = parseCsNatRange(rawAns);
      if (!natRange) continue;
      if (tr && (!Array.isArray(tr.figures) || tr.figures.length === 0) && tr.stem) {
        cleanStem = normalizeGateMatchBlocks(fixMojibakeAndSpace(tr.stem));
      } else {
        cleanStem = normalizeGateMatchBlocks(fixMojibakeAndSpace(String(row.question_text || '')));
      }
      if (!cleanStem || cleanStem.length < 15 || isVisualOrConflicted(cleanStem, row.question_text_status)) {
        continue;
      }
      natMin = natRange.min;
      natMax = natRange.max;
      natDisplay = natRange.display;
    } else {
      const indices = parseCsOptionAnswer(qType, rawAns);
      if (!indices) continue;

      if (
        tr &&
        (!Array.isArray(tr.figures) || tr.figures.length === 0) &&
        tr.stem &&
        tr.options &&
        ['A', 'B', 'C', 'D'].every((k) => typeof tr.options[k] === 'string' && tr.options[k].trim())
      ) {
        cleanStem = normalizeGateMatchBlocks(fixMojibakeAndSpace(tr.stem));
        options = ['A', 'B', 'C', 'D'].map((k) => fixMojibakeAndSpace(tr.options[k]!));
      } else {
        const extracted = extractCsOptions(fixMojibakeAndSpace(String(row.question_text || '')));
        if (!extracted) continue;
        cleanStem = normalizeGateMatchBlocks(extracted.stem);
        options = extracted.options;
      }

      if (!validateFourOpts(cleanStem, options) || isVisualOrConflicted(cleanStem, row.question_text_status)) {
        continue;
      }
      correctOptionIndices = indices;
    }

    const hash = computeGateQuestionHash('CSE', cleanStem, options, natDisplay);
    collected.push({
      id: `gateq_${hash.slice(0, 16)}`,
      contentHash: hash,
      stream: 'CSE',
      subject,
      topic: row.question_title ? fixMojibakeAndSpace(String(row.question_title)).slice(0, 120) : null,
      examYear,
      paperCode,
      shiftLabel: paperCode ? `GATE ${paperCode}` : `GATE CS ${examYear}`,
      questionType: qType,
      marks,
      negativeMarks: negativeMarksForQuestion(qType, marks),
      questionText: cleanStem,
      options,
      correctOptionIndices,
      natAnswerMin: natMin,
      natAnswerMax: natMax,
      natDisplayAnswer: natDisplay,
      explanation,
      sourceTag: `SathiyarajS/gate-pyq:${row.question_id}`,
    });
  }

  console.log(`Processed ${collected.length} clean GATE CSE/IT PYQs (2000-2026).`);

  // Fetch GATE DA official PYQs (2024, 2025, 2026) + enriched DA practice bank from gauravtiwarrii/gate-ml
  console.log('Fetching GATE DA PYQs & curated practice set from gauravtiwarrii/gate-ml...');
  const [daPyqPayload, daPracticePayload] = await Promise.all([
    fetchJson<{ questions: any[] }>(
      'https://raw.githubusercontent.com/gauravtiwarrii/gate-ml/main/data/pyq-da.json'
    ),
    fetchJson<{ questions: any[] }>(
      'https://raw.githubusercontent.com/gauravtiwarrii/gate-ml/main/data/practice-da.json'
    ),
  ]);

  const daRows = [
    ...(daPyqPayload.questions || []).map((q) => ({ ...q, _sourceKind: 'pyq-da' })),
    ...(daPracticePayload.questions || []).map((q) => ({ ...q, _sourceKind: 'practice-da' })),
  ];

  let daAdded = 0;
  for (const row of daRows) {
    const qTypeRaw = String(row.type || '').toUpperCase();
    if (qTypeRaw !== 'MCQ' && qTypeRaw !== 'MSQ' && qTypeRaw !== 'NAT') continue;
    const qType = qTypeRaw as GateQuestionTypeValue;

    const subject = DA_SUBJECT_MAP[String(row.subject || '').toLowerCase()];
    if (!subject) continue;

    // Exclude questions depending on external unattached raster figures (e.g. DA-2025-Q04)
    if (String(row.id) === 'DA-2025-Q04') continue;
    const stem = normalizeGateMatchBlocks(fixMojibakeAndSpace(String(row.q || '')));
    if (!stem || stem.length < 15 || isVisualOrConflicted(stem, null)) continue;

    const marks = Number(row.marks) === 2 ? 2 : 1;
    const tolNote = row.tol_note ? `\nTolerance Note: ${fixMojibakeAndSpace(String(row.tol_note))}` : '';
    const baseSol = fixMojibakeAndSpace(String(row.s || ''));
    const explanation =
      (baseSol + tolNote).trim().length >= 8 ? (baseSol + tolNote).trim().slice(0, 1800) : null;

    let options: string[] = [];
    let correctOptionIndices: number[] = [];
    let natMin: number | null = null;
    let natMax: number | null = null;
    let natDisplay: string | null = null;

    if (qType === 'NAT') {
      if (Array.isArray(row.a) && row.a.length >= 2) {
        const a0 = Number(row.a[0]);
        const a1 = Number(row.a[1]);
        if (!Number.isFinite(a0) || !Number.isFinite(a1)) continue;
        natMin = Math.min(a0, a1);
        natMax = Math.max(a0, a1);
      } else {
        const v = Number(row.a);
        if (!Number.isFinite(v)) continue;
        natMin = v;
        natMax = v;
      }
      natDisplay = natMin === natMax ? String(natMin) : `${natMin} to ${natMax}`;
    } else {
      if (!Array.isArray(row.o) || row.o.length !== 4) continue;
      options = row.o.map((o: any) => fixMojibakeAndSpace(String(o || '')));
      if (!validateFourOpts(stem, options)) continue;

      if (qType === 'MCQ') {
        const idx = Number(row.a);
        if (!Number.isInteger(idx) || idx < 0 || idx > 3) continue;
        correctOptionIndices = [idx];
      } else {
        if (!Array.isArray(row.a)) continue;
        const idxs = Array.from(
          new Set(row.a.map((v: any) => Number(v)).filter((i: number) => Number.isInteger(i) && i >= 0 && i <= 3))
        ).sort((a, b) => a - b);
        if (idxs.length === 0) continue;
        correctOptionIndices = idxs;
      }
    }

    const examYear = row.year ? Number(row.year) : null;
    const isPyq = row._sourceKind === 'pyq-da' && examYear;
    const paperCode = isPyq ? `DA-${examYear}` : null;
    const shiftLabel = row.paper
      ? fixMojibakeAndSpace(String(row.paper))
      : isPyq
        ? `GATE DA ${examYear}`
        : 'GATE DA Practice Bank';

    const hash = computeGateQuestionHash('DA', stem, options, natDisplay);
    collected.push({
      id: `gateq_${hash.slice(0, 16)}`,
      contentHash: hash,
      stream: 'DA',
      subject,
      topic: row.topic ? fixMojibakeAndSpace(String(row.topic)) : null,
      examYear,
      paperCode,
      shiftLabel,
      questionType: qType,
      marks,
      negativeMarks: negativeMarksForQuestion(qType, marks),
      questionText: stem,
      options,
      correctOptionIndices,
      natAnswerMin: natMin,
      natAnswerMax: natMax,
      natDisplayAnswer: natDisplay,
      explanation,
      sourceTag: `gauravtiwarrii/gate-ml:${row.id}`,
    });
    daAdded++;
  }

  console.log(`Processed ${daAdded} clean GATE DA questions (PYQs 2024–2026 + Practice Bank).`);

  // Deduplicate cleanly by contentHash
  const dedup = new Map<string, GatePoolQuestion>();
  for (const q of collected) {
    const prev = dedup.get(q.contentHash);
    if (!prev || (!prev.explanation && q.explanation)) {
      dedup.set(q.contentHash, q);
    }
  }

  const finalBank = Array.from(dedup.values());
  const countsByStream: Record<string, number> = {};
  const countsByType: Record<string, number> = {};
  const countsBySubject: Record<string, Record<string, number>> = { CSE: {}, DA: {} };

  for (const q of finalBank) {
    countsByStream[q.stream] = (countsByStream[q.stream] || 0) + 1;
    countsByType[q.questionType] = (countsByType[q.questionType] || 0) + 1;
    countsBySubject[q.stream]![q.subject] = (countsBySubject[q.stream]![q.subject] || 0) + 1;
  }

  console.log('\n=== Final Verified GATE Question Pool ===');
  console.log('Total:', finalBank.length);
  console.log('By Stream:', countsByStream);
  console.log('By Type:', countsByType);
  console.log('CSE Subjects:', countsBySubject.CSE);
  console.log('DA Subjects:', countsBySubject.DA);

  const poolPath = path.resolve(process.cwd(), 'data/gate-question-pool.json');
  await fsPromises.mkdir(path.dirname(poolPath), { recursive: true });
  await fsPromises.writeFile(
    poolPath,
    JSON.stringify(
      {
        version: '1.0',
        generatedAt: new Date().toISOString(),
        totalQuestions: finalBank.length,
        countsByStream,
        countsByType,
        countsBySubject,
        questions: finalBank,
      },
      null,
      2
    ),
    'utf-8'
  );

  // Sync GateCutoffBenchmark seeds & replace GateQuestion pool in Neon PostgreSQL
  for (const seed of INITIAL_GATE_CUTOFF_SEEDS) {
    await prisma.gateCutoffBenchmark.upsert({
      where: { examYear_stream: { examYear: seed.examYear, stream: seed.stream } },
      update: { ...seed },
      create: { ...seed },
    });
  }

  await prisma.gateQuestion.deleteMany({});
  for (let i = 0; i < finalBank.length; i += 400) {
    const slice = finalBank.slice(i, i + 400);
    await prisma.gateQuestion.createMany({
      data: slice.map((q) => ({
        id: q.id,
        contentHash: q.contentHash,
        stream: q.stream,
        subject: q.subject,
        topic: q.topic,
        examYear: q.examYear,
        paperCode: q.paperCode,
        shiftLabel: q.shiftLabel,
        questionType: q.questionType,
        marks: q.marks,
        negativeMarks: q.negativeMarks,
        questionText: q.questionText,
        options: q.options as unknown as string[],
        correctOptionIndices: q.correctOptionIndices as unknown as number[],
        natAnswerMin: q.natAnswerMin,
        natAnswerMax: q.natAnswerMax,
        natDisplayAnswer: q.natDisplayAnswer,
        explanation: q.explanation,
        sourceTag: q.sourceTag,
      })),
      skipDuplicates: true,
    });
  }

  console.log(`Synced ${finalBank.length} GATE questions & cutoff benchmarks to ${poolPath} & Neon PostgreSQL.`);
  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error('GATE PYQ fetch failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
