import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import { pathToFileURL } from 'url';
import dotenv from 'dotenv';
import mammoth from 'mammoth';
import { prisma } from '../src/lib/prisma';
import {
  computeQuestionHash,
  resolvePoolFilePath,
  SscBankService,
  SscPoolQuestion,
} from '../src/services/sscBankService';
import { SscSectionValue, SscTierValue } from '../src/lib/sscConstants';
import { invokeStructuredJson } from '../src/lib/ai';
import { z } from 'zod';

dotenv.config();

const AiExtractedBatchSchema = z.object({
  questions: z.array(
    z.object({
      section: z.enum([
        'REASONING',
        'GENERAL_AWARENESS',
        'QUANT',
        'ENGLISH',
        'COMPUTER',
      ]),
      questionText: z.string().min(4),
      options: z.array(z.string().min(1)).length(4),
      correctOptionIndex: z.number().int().min(0).max(3),
      explanation: z.string().optional(),
      topicTag: z.string().optional(),
    })
  ),
});

function parseArgs() {
  const args = process.argv.slice(2);
  let dir = path.resolve(process.cwd(), '../pyq');
  if (!fs.existsSync(dir)) dir = path.resolve(process.cwd(), '../pyqs');
  if (!fs.existsSync(dir)) dir = path.resolve(process.cwd(), 'pyq');
  if (!fs.existsSync(dir)) dir = path.resolve(process.cwd(), 'pyqs');

  const replace = args.includes('--replace');
  const dryRun = args.includes('--dry-run');
  const skipUnverified2026 = args.includes('--skip-unverified-2026');
  const useAiFallback = args.includes('--ai') || args.includes('--ocr');

  const dirFlagIdx = args.findIndex((a) => a === '--dir');
  if (dirFlagIdx >= 0 && args[dirFlagIdx + 1]) {
    dir = path.resolve(args[dirFlagIdx + 1]!);
  }

  return { dir, replace, dryRun, skipUnverified2026, useAiFallback };
}

function inferMetaFromFilename(fileName: string): {
  sourceTier: SscTierValue;
  defaultSection: SscSectionValue;
  examYear: number | null;
  shiftLabel: string;
} {
  const lower = fileName.toLowerCase();
  const sourceTier: SscTierValue = /tier[\s_-]*2|t2|mains/.test(lower) ? 'TIER_2' : 'TIER_1';

  let defaultSection: SscSectionValue = 'GENERAL_AWARENESS';
  if (/reason|gi/.test(lower)) defaultSection = 'REASONING';
  else if (/quant|math|aptitude/.test(lower)) defaultSection = 'QUANT';
  else if (/eng|vocab|grammar/.test(lower)) defaultSection = 'ENGLISH';
  else if (/comp|it|tech/.test(lower)) defaultSection = 'COMPUTER';

  const yearMatch = fileName.match(/20(1[5-9]|2[0-9])/);
  const examYear = yearMatch ? Number(yearMatch[0]) : null;
  const shiftLabel = path.basename(fileName, path.extname(fileName)).replace(/[_-]+/g, ' ').trim();

  return { sourceTier, defaultSection, examYear, shiftLabel };
}

function cleanTextStr(s: string): string {
  return s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function isFigureDependent(stem: string, options: string[]): boolean {
  const cleanOpts = options.map((o) => cleanTextStr(o));
  if (cleanOpts.some((o) => o.length === 0 || o.length > 135)) return true;
  if (new Set(cleanOpts.map((o) => o.toLowerCase())).size < 4) return true;
  // Reject unparsed column bleed where another question/option/answer marker leaked into an option
  if (
    cleanOpts.some(
      (o) =>
        /\([A-D]\)/i.test(o) ||
        /\bAns\s*[:\-]/i.test(o) ||
        /\b\d{1,3}\.\s+[A-Z][a-z]/.test(o)
    )
  ) {
    return true;
  }
  if (/[\u0900-\u097F]/.test(stem) || cleanOpts.some((o) => /[\u0900-\u097F]/.test(o))) {
    return true;
  }
  if (stem.length < 12 || stem.length > 1200) return true;
  const lower = stem.toLowerCase();
  const figurePhrases = [
    'given figure',
    'following figure',
    'above figure',
    'figure below',
    'shown below',
    'mirror is placed',
    'embedded in',
    'paper is folded',
    'unfolded',
    'which figure',
    'dice shown',
    'two positions of a dice',
    'study the given pattern carefully and select the number',
    'choose the best alternative',
    'study the given pie',
    'study the given bar',
    'study the given graph',
    'study the following table',
    'given table shows',
    'histogram',
    'bar graph shows',
    'pie chart',
    'given chart',
    'following bar',
    'following pie',
    'following line graph',
    'following table',
    'in the given triangle',
    'in the adjoining figure',
  ];
  return figurePhrases.some((p) => lower.includes(p));
}

function normalizeSectionToken(tok: string, fallback: SscSectionValue): SscSectionValue {
  const lower = tok.toLowerCase();
  if (/reason|general intelligence|gi\b/.test(lower)) return 'REASONING';
  if (/quant|math|arith|geom|alg/.test(lower)) return 'QUANT';
  if (/comp|computer knowledge/.test(lower)) return 'COMPUTER';
  if (/eng|comprehension/.test(lower)) return 'ENGLISH';
  if (/ga|general awareness|general knowledge|general studies/.test(lower)) return 'GENERAL_AWARENESS';
  return fallback;
}

function isGreenHex(hex: string): boolean {
  const m = hex.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return g > r + 40 && g > b + 40;
}

type Mat = [number, number, number, number, number, number];
function mulMat(m1: Mat, m2: Mat): Mat {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

interface ExtractedPageData {
  page: number;
  sortedLines: string[];
  leftColLines: string[];
  rightColLines: string[];
  greenOptionTexts: string[];
  imageCount: number;
  nonRedDrawYs: number[];
}

async function loadPdfPagesDetailed(
  pdfPath: string,
  maxPages?: number
): Promise<ExtractedPageData[]> {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
  const fontsPath = path.resolve(path.dirname(workerPath), '../../standard_fonts');
  const standardFontDataUrl = pathToFileURL(fontsPath).href + '/';

  const OPS = pdfjsLib.OPS;
  const opNames: Record<number, string> = {};
  for (const [k, v] of Object.entries(OPS)) opNames[v as number] = k;

  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const pdf = await pdfjsLib.getDocument({
    data,
    standardFontDataUrl,
    verbosity: 0,
  }).promise;

  const pages: ExtractedPageData[] = [];
  const limit = maxPages ? Math.min(pdf.numPages, maxPages) : pdf.numPages;

  for (let p = 1; p <= limit; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const ops = await page.getOperatorList();

    // Group positioned text spans
    const allLineMap = new Map<number, { x: number; str: string }[]>();
    const leftLineMap = new Map<number, { x: number; str: string }[]>();
    const rightLineMap = new Map<number, { x: number; str: string }[]>();

    for (const it of tc.items as any[]) {
      if (!('str' in it)) continue;
      const str = cleanTextStr(it.str);
      if (!str) continue;
      const x = Number(it.transform[4]) || 0;
      const y = Number(it.transform[5]) || 0;
      const yBucket = Math.round(y / 3.5) * 3.5;

      if (!allLineMap.has(yBucket)) allLineMap.set(yBucket, []);
      allLineMap.get(yBucket)!.push({ x, str });

      // Column split for two-column formats like SSC CGL 2026 PDF (mid ~290pt on ~595pt page)
      if (y > 715 && x > 100) {
        // Top header banner stays in left column order first
        if (!leftLineMap.has(yBucket)) leftLineMap.set(yBucket, []);
        leftLineMap.get(yBucket)!.push({ x, str });
      } else if (x < 298) {
        if (!leftLineMap.has(yBucket)) leftLineMap.set(yBucket, []);
        leftLineMap.get(yBucket)!.push({ x, str });
      } else {
        if (!rightLineMap.has(yBucket)) rightLineMap.set(yBucket, []);
        rightLineMap.get(yBucket)!.push({ x, str });
      }
    }

    const bucketToLines = (m: Map<number, { x: number; str: string }[]>) =>
      Array.from(m.keys())
        .sort((a, b) => b - a)
        .map((y) =>
          m
            .get(y)!
            .sort((a, b) => a.x - b.x)
            .map((i) => i.str)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
        )
        .filter(Boolean);

    // Inspect colors & image draw marks for TCS iON green answer detection
    const stack: Mat[] = [];
    let ctm: Mat = [1, 0, 0, 1, 0, 0];
    let currentFill = '';
    const greenOptionTexts: string[] = [];
    let imageCount = 0;
    const redImgCounts = new Map<string, number>();
    const allSmallImages: { name: string; x: number; y: number }[] = [];

    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i] as number;
      const args = ops.argsArray[i] as any[];
      const name = opNames[fn] || '';
      if (name === 'save') stack.push([...ctm]);
      else if (name === 'restore') ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      else if (name === 'transform' && Array.isArray(args) && args.length === 6) {
        ctm = mulMat(ctm, args as Mat);
      } else if (name === 'setFillRGBColor') {
        currentFill = String(args?.[0] || '');
      } else if (name === 'showText' && isGreenHex(currentFill)) {
        const txt = Array.isArray(args?.[0])
          ? args[0].map((g: any) => (typeof g === 'object' && g?.unicode ? g.unicode : '')).join('')
          : '';
        if (txt.trim()) greenOptionTexts.push(cleanTextStr(txt));
      } else if (name === 'paintImageXObject' || name === 'paintImageMaskXObject') {
        imageCount++;
        const w = Math.abs(ctm[0]);
        const h = Math.abs(ctm[3]);
        if (w <= 20 && h <= 16) {
          const imgName = String(args?.[0] || '');
          redImgCounts.set(imgName, (redImgCounts.get(imgName) || 0) + 1);
          allSmallImages.push({ name: imgName, x: Math.round(ctm[4]), y: Math.round(ctm[5]) });
        }
      }
    }

    // Notice in 2023.pdf Testbook sheet: the checkmark bitmap fails JBIG2 OR differs from red X bitmap!
    // Identify any small icon image whose frequency differs sharply OR mark non-matching option X coordinates.
    let redIconName = '';
    let maxFreq = 0;
    for (const [nm, cnt] of redImgCounts.entries()) {
      if (cnt > maxFreq) {
        maxFreq = cnt;
        redIconName = nm;
      }
    }
    const greenTickYs = allSmallImages
      .filter((im) => im.name !== redIconName)
      .map((im) => im.y);

    // Also attach raw small red image Ys? Actually returning greenTickYs + option x positions via page items works cleanly.
    //Wait: track x coordinates of option lines `[1-4].` directly from tc.items for fallback when `#37ac3f` image failed JBIG2!
    pages.push({
      page: p,
      sortedLines: bucketToLines(allLineMap),
      leftColLines: bucketToLines(leftLineMap),
      rightColLines: bucketToLines(rightLineMap),
      greenOptionTexts,
      imageCount,
      nonRedDrawYs: greenTickYs,
    });
    page.cleanup();
  }

  await pdf.cleanup();
  return pages;
}

/**
 * Format 1 Parser: Official TCS iON Response Sheets (2021, 2022, 2023, 2024 PDFs).
 * Strips Testbook promo banners, extracts Q.1..Q.25 across 4 SSC sections, captures Comprehension passages,
 * detects official green answer via RGB text color OR option-prefix X-offset (+1..2px when green icon precedes correct row),
 * and skips image/diagram-only questions with empty options.
 */
async function parseTcsIonResponseSheet(
  pdfPath: string,
  meta: { sourceTier: SscTierValue; examYear: number | null; shiftLabel: string; fileName: string }
): Promise<SscPoolQuestion[]> {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
  const fontsPath = path.resolve(path.dirname(workerPath), '../../standard_fonts');
  const standardFontDataUrl = pathToFileURL(fontsPath).href + '/';

  const OPS = pdfjsLib.OPS;
  const opNames: Record<number, string> = {};
  for (const [k, v] of Object.entries(OPS)) opNames[v as number] = k;

  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const pdf = await pdfjsLib.getDocument({ data, standardFontDataUrl, verbosity: 0 }).promise;

  const SECTION_ORDER: SscSectionValue[] = [
    'REASONING',
    'GENERAL_AWARENESS',
    'QUANT',
    'ENGLISH',
  ];

  // Extract flat sequential lines WITH green-option set per page + option x-coordinates
  interface LineRecord {
    text: string;
    minX: number;
    page: number;
    greenTexts: Set<string>;
  }

  const allLines: LineRecord[] = [];
  let detectedShift = meta.shiftLabel;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const ops = await page.getOperatorList();

    const greenSet = new Set<string>();
    let currentFill = '';
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i] as number;
      const args = ops.argsArray[i] as any[];
      const nm = opNames[fn] || '';
      if (nm === 'setFillRGBColor') currentFill = String(args?.[0] || '');
      else if (nm === 'showText' && isGreenHex(currentFill)) {
        const s = Array.isArray(args?.[0])
          ? args[0].map((g: any) => (typeof g === 'object' && g?.unicode ? g.unicode : '')).join('')
          : '';
        const cleaned = cleanTextStr(s);
        if (cleaned) greenSet.add(cleaned);
      }
    }

    const rowMap = new Map<number, { x: number; str: string }[]>();
    for (const it of tc.items as any[]) {
      if (!('str' in it)) continue;
      const s = cleanTextStr(it.str);
      if (!s) continue;
      const yb = Math.round((Number(it.transform[5]) || 0) / 3.5) * 3.5;
      if (!rowMap.has(yb)) rowMap.set(yb, []);
      rowMap.get(yb)!.push({ x: Number(it.transform[4]) || 0, str: s });
    }

    const ys = Array.from(rowMap.keys()).sort((a, b) => b - a);
    for (const y of ys) {
      const items = rowMap.get(y)!.sort((a, b) => a.x - b.x);
      const joined = items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
      if (!joined) continue;

      // Capture shift date metadata from page 3/4
      if (p <= 4) {
        const mShift = joined.match(/(\d{1,2}\s+[A-Za-z]+\s+20\d{2}\s+Shift\s+\d)/i);
        if (mShift) detectedShift = mShift[1]!;
      }

      // Skip boilerplate footers & headers
      if (
        /https?:\/\/link\.testbook|Page\s*-|ONESUBSCRIPTION|TRIALSTARTS|MOCKTESTS|Previous Year Paper|Exam Date|Exam Time|Subject CGLE|Combined Graduate [Ll]evel Examination/i.test(
          joined
        )
      ) {
        continue;
      }

      allLines.push({
        text: joined,
        minX: items[0]!.x,
        page: p,
        greenTexts: greenSet,
      });
    }
    page.cleanup();
  }
  await pdf.cleanup();

  // Walk sequential lines and parse questions
  const results: SscPoolQuestion[] = [];
  let sectionIdx = 0;
  let lastQNum = 0;
  let activeComprehension = '';
  let inComprehension = false;

  let curQNum: number | null = null;
  let curStemLines: string[] = [];
  let curOptions: { text: string; minX: number }[] = [];
  let curGreenSet = new Set<string>();
  let inAnsSection = false;

  const flushQuestion = () => {
    if (curQNum === null) return;
    const section = SECTION_ORDER[Math.min(3, sectionIdx)] || 'GENERAL_AWARENESS';

    if (curOptions.length === 4) {
      const cleanOpts = curOptions.map((o) =>
        o.text.replace(/^[1-4]\.\s*/, '').trim()
      ) as [string, string, string, string];

      let stem = curStemLines.join('\n').trim();
      // Attach active comprehension passage if subquestion references blank/passage
      if (
        activeComprehension &&
        (stem.toLowerCase().includes('blank') ||
          stem.toLowerCase().includes('passage') ||
          stem.toLowerCase().includes('subquestion') ||
          section === 'ENGLISH')
      ) {
        if (!stem.includes(activeComprehension.slice(0, 40))) {
          stem = `${activeComprehension}\n\n${stem}`;
        }
      }

      if (!isFigureDependent(stem, cleanOpts)) {
        // Resolve correctOptionIndex:
        // 1) Exact green text match from #40c64b / #37ac3f runs (exact or normalized without spaces)
        let ansIdx = -1;
        const greenNorms = Array.from(curGreenSet).map((g) => g.replace(/\s+/g, '').toLowerCase());
        for (let i = 0; i < 4; i++) {
          const optFull = curOptions[i]!.text.replace(/\s+/g, '').toLowerCase();
          const optBody = cleanOpts[i]!.replace(/\s+/g, '').toLowerCase();
          if (
            greenNorms.some(
              (gn) =>
                gn === optFull ||
                gn === `${i + 1}.${optBody}` ||
                (optBody.length >= 2 && gn.endsWith(optBody))
            )
          ) {
            ansIdx = i;
            break;
          }
        }

        // 2) Fallback for 2023.pdf (where JBIG2 green tick fails decode, pushing correct row x +1..2pt right!)
        if (ansIdx === -1) {
          const minOptionX = Math.min(...curOptions.map((o) => o.minX));
          const shifted = curOptions
            .map((o, idx) => ({ idx, diff: o.minX - minOptionX }))
            .filter((o) => o.diff >= 0.8);
          if (shifted.length === 1) {
            ansIdx = shifted[0]!.idx;
          }
        }

        if (ansIdx >= 0 && ansIdx <= 3) {
          const hash = computeQuestionHash(section, stem, cleanOpts);
          results.push({
            id: `sscq_${hash.slice(0, 16)}`,
            contentHash: hash,
            sourceTier: meta.sourceTier,
            section,
            examYear: meta.examYear,
            shiftLabel: detectedShift,
            questionText: stem,
            options: cleanOpts,
            correctOptionIndex: ansIdx,
            explanation: null,
            sourceFile: meta.fileName,
          });
        }
      }
    }

    curQNum = null;
    curStemLines = [];
    curOptions = [];
    curGreenSet = new Set<string>();
    inAnsSection = false;
  };

  for (const lr of allLines) {
    const line = lr.text;

    if (/^Section\s*:/i.test(line)) {
      // Footer/header confirmation; section transitions reliably occur when Q.1 resets
      continue;
    }

    if (/^Comprehension\s*:/i.test(line)) {
      flushQuestion();
      activeComprehension = line;
      inComprehension = true;
      continue;
    }

    const subQMatch = line.match(/^SubQuestion\s+No\s*[:\-]\s*(\d+)/i);
    if (subQMatch) {
      inComprehension = false;
      continue;
    }

    const qStart = line.match(/^Q\.(\d+)\s*(.*)$/);
    if (qStart) {
      inComprehension = false;
      flushQuestion();
      const qNum = Number(qStart[1]);
      if (lastQNum >= 20 && qNum === 1 && sectionIdx < 3) {
        sectionIdx += 1;
        activeComprehension = '';
      }
      lastQNum = qNum;
      curQNum = qNum;
      if (qStart[2]?.trim()) curStemLines.push(qStart[2].trim());
      lr.greenTexts.forEach((g) => curGreenSet.add(g));
      continue;
    }

    if (inComprehension) {
      activeComprehension += '\n' + line;
      continue;
    }

    if (curQNum === null) continue;

    lr.greenTexts.forEach((g) => curGreenSet.add(g));

    if (/^(Question ID|Status|Chosen Option)\s*:/i.test(line)) {
      continue;
    }

    const ansOptLine = line.match(/^(?:Ans\s+)?([1-4])\.\s*(.*)$/);
    if (ansOptLine) {
      inAnsSection = true;
      curOptions.push({
        text: `${ansOptLine[1]}. ${(ansOptLine[2] || '').trim()}`,
        minX: lr.minX,
      });
      continue;
    }

    if (/^Ans$/i.test(line)) {
      inAnsSection = true;
      continue;
    }

    if (inAnsSection && curOptions.length > 0 && curOptions.length < 4) {
      // Multi-line option continuation
      const last = curOptions[curOptions.length - 1]!;
      last.text = `${last.text} ${line}`.trim();
      continue;
    }

    if (!inAnsSection) {
      curStemLines.push(line);
    }
  }
  flushQuestion();

  return results;
}

/**
 * Format 2 Parser: 2025.pdf Bilingual Testbook Smart Sheet (Que. N + 1..4 + Correct Option - N).
 */
async function parseBilingualTestbookPdf(
  pdfPath: string,
  meta: { sourceTier: SscTierValue; examYear: number | null; shiftLabel: string; fileName: string }
): Promise<SscPoolQuestion[]> {
  const pages = await loadPdfPagesDetailed(pdfPath);
  const lines = pages.flatMap((p) => p.sortedLines);

  const results: SscPoolQuestion[] = [];
  const seenEngQNums = new Set<number>();

  let curQNum: number | null = null;
  let blockLines: string[] = [];

  const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);

  const inferSectionByNum = (qNum: number): SscSectionValue => {
    if (qNum <= 25) return 'REASONING';
    if (qNum <= 50) return 'GENERAL_AWARENESS';
    if (qNum <= 75) return 'QUANT';
    return 'ENGLISH';
  };

  const flushBlock = () => {
    if (curQNum === null || blockLines.length === 0) return;
    const fullText = blockLines.join('\n');
    // Skip the Hindi duplicate block if English block for curQNum already captured, OR if block is predominantly Devanagari
    if (seenEngQNums.has(curQNum) || hasDevanagari(fullText)) {
      curQNum = null;
      blockLines = [];
      return;
    }

    const ansMatch = fullText.match(/Correct Option\s*-\s*([1-4])/i);
    if (!ansMatch) {
      curQNum = null;
      blockLines = [];
      return;
    }
    const ansIdx = Number(ansMatch[1]) - 1;

    // Split options 1. .. 4.
    const opts: string[] = [];
    const stemLines: string[] = [];
    for (const l of blockLines) {
      if (/^Correct Option\s*-/i.test(l)) continue;
      const om = l.match(/^([1-4])\.\s*(.+)$/);
      if (om) {
        opts.push(om[2]!.trim());
      } else if (opts.length === 0) {
        stemLines.push(l);
      } else {
        opts[opts.length - 1] = `${opts[opts.length - 1]} ${l}`.trim();
      }
    }

    const stem = stemLines.join('\n').trim();
    if (opts.length === 4 && !isFigureDependent(stem, opts)) {
      seenEngQNums.add(curQNum);
      const section = inferSectionByNum(curQNum);
      const cleanOpts = opts as [string, string, string, string];
      const hash = computeQuestionHash(section, stem, cleanOpts);
      results.push({
        id: `sscq_${hash.slice(0, 16)}`,
        contentHash: hash,
        sourceTier: meta.sourceTier,
        section,
        examYear: meta.examYear,
        shiftLabel: '12 Sept 2025 Shift 2',
        questionText: stem,
        options: cleanOpts,
        correctOptionIndex: ansIdx,
        explanation: null,
        sourceFile: meta.fileName,
      });
    }

    curQNum = null;
    blockLines = [];
  };

  for (const line of lines) {
    if (/^\d+\s+Questions$/i.test(line) || /^Similar-Based Paper$/i.test(line)) continue;
    const qm = line.match(/^Que\.\s*(\d+)\s*(.*)$/i);
    if (qm) {
      flushBlock();
      curQNum = Number(qm[1]);
      if (qm[2]?.trim()) blockLines.push(qm[2].trim());
      continue;
    }
    if (curQNum !== null) blockLines.push(line);
  }
  flushBlock();

  return results;
}

/**
 * Format 3 Parser: 2026.pdf Two-Column Multi-Shift Compilation (`01. ... (A)... (B)... (C)... (D)... Ans: X`).
 */
async function parseTwoColumn2026Pdf(
  pdfPath: string,
  meta: { sourceTier: SscTierValue; examYear: number | null; shiftLabel: string; fileName: string }
): Promise<SscPoolQuestion[]> {
  const pages = await loadPdfPagesDetailed(pdfPath);
  const lines = pages.flatMap((p) => [...p.leftColLines, ...p.rightColLines]);

  const results: SscPoolQuestion[] = [];
  let currentSection: SscSectionValue = 'REASONING';
  let currentShift = meta.shiftLabel;
  let curQNum: number | null = null;
  let blockLines: string[] = [];

  const flushBlock = () => {
    if (curQNum === null || blockLines.length === 0) return;
    const text = blockLines.join(' ').replace(/\s+/g, ' ').trim();
    const m = text.match(
      /^([\s\S]+?)\(A\)\s*([\s\S]*?)\s*\(B\)\s*([\s\S]*?)\s*\(C\)\s*([\s\S]*?)\s*\(D\)\s*([\s\S]*?)\s*Ans\s*[:\-]\s*([A-D])\b/i
    );
    if (m) {
      const stem = cleanTextStr(m[1]!);
      const opts: [string, string, string, string] = [
        cleanTextStr(m[2]!),
        cleanTextStr(m[3]!),
        cleanTextStr(m[4]!),
        cleanTextStr(m[5]!),
      ];
      const ansChar = m[6]!.toUpperCase();
      const ansIdx = ansChar === 'B' ? 1 : ansChar === 'C' ? 2 : ansChar === 'D' ? 3 : 0;

      if (!isFigureDependent(stem, opts)) {
        const hash = computeQuestionHash(currentSection, stem, opts);
        results.push({
          id: `sscq_${hash.slice(0, 16)}`,
          contentHash: hash,
          sourceTier: meta.sourceTier,
          section: currentSection,
          examYear: meta.examYear,
          shiftLabel: currentShift,
          questionText: stem,
          options: opts,
          correctOptionIndex: ansIdx,
          explanation: null,
          sourceFile: meta.fileName,
        });
      }
    }

    curQNum = null;
    blockLines = [];
  };

  for (const line of lines) {
    if (/^\d{1,3}$/.test(line)) continue; // page number footer
    if (/SSC CGL 202\d/i.test(line)) {
      flushBlock();
      currentShift = line.trim();
      continue;
    }
    if (
      /^(GENERAL INTELLIGENCE|GENERAL AWARENESS|QUANTITATIVE APTITUDE|ENGLISH LANGUAGE|ENGLISH COMPREHENSION)/i.test(
        line
      )
    ) {
      flushBlock();
      currentSection = normalizeSectionToken(line, currentSection);
      continue;
    }

    const qm = line.match(/^0?(\d{1,3})\.\s*(.+)$/);
    if (qm) {
      const qn = Number(qm[1]);
      // Guard against numbered statements inside a comprehension/puzzles block matching `1. ...` when options aren't started yet unless >=1
      const insidePassage = blockLines.some((b) => /\bArrange\b|\bstatements\b|Comprehension/i.test(b)) && qn <= 5;
      if (!insidePassage) {
        flushBlock();
        curQNum = qn;
        blockLines.push(qm[2]!.trim());
        continue;
      }
    }

    if (curQNum !== null) {
      blockLines.push(line);
      if (/\bAns\s*[:\-]\s*[A-D]\b/i.test(line)) {
        flushBlock();
      }
    }
  }
  flushBlock();

  return results;
}

async function ingestFolder() {
  const { dir, replace, dryRun, skipUnverified2026, useAiFallback } = parseArgs();
  const poolFile = resolvePoolFilePath();

  let combined: SscPoolQuestion[] = [];
  let preservedComputer: SscPoolQuestion[] = [];
  if (fs.existsSync(poolFile)) {
    const existingRaw = JSON.parse(await fsPromises.readFile(poolFile, 'utf-8'));
    const existingList: SscPoolQuestion[] = Array.isArray(existingRaw)
      ? existingRaw
      : existingRaw.questions || [];
    if (replace) {
      preservedComputer = existingList.filter((q) => q.section === 'COMPUTER');
    } else {
      combined = existingList;
    }
  }

  if (!fs.existsSync(dir)) {
    console.error(`PYQ directory not found: ${dir}`);
    process.exit(1);
  }

  const walkFiles = async (folder: string): Promise<string[]> => {
    const entries = await fsPromises.readdir(folder, { withFileTypes: true });
    const files: string[] = [];
    for (const e of entries) {
      const full = path.join(folder, e.name);
      if (e.isDirectory()) files.push(...(await walkFiles(full)));
      else files.push(full);
    }
    return files;
  };

  const files = (await walkFiles(dir)).sort();
  console.log(`Found ${files.length} PYQ file(s) in ${dir}`);
  const extractedFromFolder: SscPoolQuestion[] = [];

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    const fileName = path.basename(filePath);
    const meta = inferMetaFromFilename(fileName);

    if (ext === '.pdf') {
      if (skipUnverified2026 && fileName.includes('2026')) {
        console.log(`  Skipping ${fileName} (--skip-unverified-2026)`);
        continue;
      }

      // Inspect first 5 pages to classify PDF format cleanly
      const samplePages = await loadPdfPagesDetailed(filePath, 5);
      const sampleJoined = samplePages.map((p) => p.sortedLines.join('\n')).join('\n');

      let parsed: SscPoolQuestion[] = [];
      if (/Que\.\s*\d+/i.test(sampleJoined) && /Correct Option\s*-/i.test(sampleJoined)) {
        parsed = await parseBilingualTestbookPdf(filePath, {
          ...meta,
          fileName,
        });
      } else if (/\(A\)[\s\S]{1,120}\(B\)[\s\S]{1,120}Ans\s*:/i.test(sampleJoined)) {
        parsed = await parseTwoColumn2026Pdf(filePath, {
          ...meta,
          fileName,
        });
      } else if (/Question ID\s*:|Q\.\d+\s/i.test(sampleJoined)) {
        parsed = await parseTcsIonResponseSheet(filePath, {
          ...meta,
          fileName,
        });
      } else {
        const rawText = await SscBankService.extractFileRawText(filePath);
        parsed = SscBankService.parseTextPyqBlocks(rawText, {
          sourceTier: meta.sourceTier,
          defaultSection: meta.defaultSection,
          examYear: meta.examYear,
          shiftLabel: meta.shiftLabel,
          sourceFile: fileName,
        });
      }

      if (parsed.length === 0 && useAiFallback) {
        const rawText = await SscBankService.extractFileRawText(filePath);
        const chunks = rawText.match(/[\s\S]{1,9000}/g) || [];
        for (const chunk of chunks.slice(0, 10)) {
          const aiBatch = await invokeStructuredJson(
            'Extract all SSC CGL MCQs with 4 options and 0-based correct index.',
            chunk,
            AiExtractedBatchSchema,
            undefined,
            'SscPyqExtract'
          ).catch(() => ({ questions: [] }));

          for (const q of aiBatch.questions) {
            const opts = q.options as [string, string, string, string];
            const hash = computeQuestionHash(q.section, q.questionText, opts);
            parsed.push({
              id: `sscq_${hash.slice(0, 16)}`,
              contentHash: hash,
              sourceTier: meta.sourceTier,
              section: q.section,
              examYear: meta.examYear,
              shiftLabel: meta.shiftLabel,
              questionText: q.questionText,
              options: opts,
              correctOptionIndex: q.correctOptionIndex,
              explanation: q.explanation || null,
              sourceFile: fileName,
              topicTag: q.topicTag || null,
            });
          }
        }
      }

      const secBreakdown: Record<string, number> = {};
      for (const q of parsed) secBreakdown[q.section] = (secBreakdown[q.section] || 0) + 1;
      console.log(`  Parsed ${parsed.length} valid text Qs from ${fileName}`, secBreakdown);
      extractedFromFolder.push(...parsed);
      continue;
    }

    if (ext === '.json') {
      const rawJson = JSON.parse(await fsPromises.readFile(filePath, 'utf-8'));
      const list = Array.isArray(rawJson) ? rawJson : rawJson.questions || [];
      for (const item of list) {
        if (!item?.questionText || !Array.isArray(item.options) || item.options.length !== 4) continue;
        const section = normalizeSectionToken(String(item.section || ''), meta.defaultSection);
        const opts = item.options.map((o: unknown) => String(o)) as [string, string, string, string];
        const hash = computeQuestionHash(section, String(item.questionText), opts);
        extractedFromFolder.push({
          id: `sscq_${hash.slice(0, 16)}`,
          contentHash: hash,
          sourceTier: item.sourceTier === 'TIER_2' ? 'TIER_2' : meta.sourceTier,
          section,
          examYear: typeof item.examYear === 'number' ? item.examYear : meta.examYear,
          shiftLabel: item.shiftLabel || meta.shiftLabel,
          questionText: String(item.questionText),
          options: opts,
          correctOptionIndex: Math.min(3, Math.max(0, Number(item.correctOptionIndex) || 0)),
          explanation: item.explanation || null,
          sourceFile: fileName,
          topicTag: item.topicTag || null,
        });
      }
      continue;
    }

    if (['.txt', '.md', '.docx', '.doc'].includes(ext)) {
      const rawText = await SscBankService.extractFileRawText(filePath);
      const parsed = SscBankService.parseTextPyqBlocks(rawText, {
        sourceTier: meta.sourceTier,
        defaultSection: meta.defaultSection,
        examYear: meta.examYear,
        shiftLabel: meta.shiftLabel,
        sourceFile: fileName,
      });
      console.log(`  Parsed ${parsed.length} Qs from ${fileName}`);
      extractedFromFolder.push(...parsed);
    }
  }

  const hasComputerInNew = extractedFromFolder.some((q) => q.section === 'COMPUTER');
  const seedFallback =
    replace && !hasComputerInNew && preservedComputer.length > 0 ? preservedComputer : [];
  if (seedFallback.length > 0) {
    console.log(
      `  Preserving ${seedFallback.length} Computer Knowledge Tier-2 question(s) (no Computer PDF in folder).`
    );
  }

  const mapByHash = new Map<string, SscPoolQuestion>();
  for (const q of [...combined, ...seedFallback, ...extractedFromFolder]) {
    mapByHash.set(q.contentHash, q);
  }
  const finalBank = Array.from(mapByHash.values());

  const countsBySection: Record<string, number> = {};
  for (const q of finalBank) countsBySection[q.section] = (countsBySection[q.section] || 0) + 1;
  console.log(`\nTotal unique questions ready: ${finalBank.length}`, countsBySection);

  if (dryRun) {
    console.log('Dry-run complete (no files or DB modified).');
    await prisma.$disconnect();
    return;
  }

  await fsPromises.mkdir(path.dirname(poolFile), { recursive: true });
  await fsPromises.writeFile(
    poolFile,
    JSON.stringify(
      {
        version: '1.0',
        generatedAt: new Date().toISOString(),
        totalQuestions: finalBank.length,
        countsBySection,
        questions: finalBank,
      },
      null,
      2
    ),
    'utf-8'
  );

  if (replace) {
    await prisma.sscQuestion.deleteMany({});
  }

  await prisma.sscQuestion.createMany({
    data: finalBank.map((q) => ({
      id: q.id,
      contentHash: q.contentHash,
      sourceTier: q.sourceTier,
      section: q.section,
      examYear: q.examYear,
      shiftLabel: q.shiftLabel || null,
      questionText: q.questionText,
      questionTextHi: q.questionTextHi || null,
      imageUrl: q.imageUrl || null,
      options: q.options as unknown as string[],
      correctOptionIndex: q.correctOptionIndex,
      explanation: q.explanation || null,
      sourceFile: q.sourceFile || null,
      topicTag: q.topicTag || null,
    })),
    skipDuplicates: true,
  });

  console.log(`Saved ${finalBank.length} questions to ${poolFile} & PostgreSQL SscQuestion.`);
  await prisma.$disconnect();
}

ingestFolder().catch(async (err) => {
  console.error('PYQ ingestion failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
