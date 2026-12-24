import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import { pathToFileURL } from 'url';
import dotenv from 'dotenv';
import { prisma } from '../src/lib/prisma';
import {
  cleanPdfLigatures,
  computeQuestionHash,
  parseEnglishPassageQuestion,
  resolvePoolFilePath,
  SscPoolQuestion,
} from '../src/services/sscBankService';
import {
  hasMarkdownTable,
  isBrokenTableOrMatchQuestion,
  normalizeEmbeddedTables,
} from '../src/lib/sscTableParser';
import { SscSectionValue, SscTierValue } from '../src/lib/sscConstants';

dotenv.config();

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'AI-LMS-PYQ-Fetcher/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeMathAndText(raw: string, quoteInlineBold = false): string {
  let s = cleanPdfLigatures(String(raw || ''))
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\u200B-\u200D\uFEFF]/g, '')
    // Decode common HTML entities and preserve underlined/bolded target spans
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, '’')
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<(?:li)[^>]*>/gi, '• ')
    .replace(/<(?:t[dh])[^>]*>/gi, ' ')
    .replace(/<u[^>]*>([^<]{1,80})<\/u>/gi, (_, inner: string) =>
      quoteInlineBold ? ` “${inner.trim()}” ` : ` ${inner.trim()} `
    )
    .replace(/<[^>]{1,2000}>/g, ' ')
    .replace(/<(?:ul|ol|div|span|p|li|table|tr|td|th|font|strong|b|i|u)\b[^>\n]*$/gim, ' ')
    // Clean Testbook watermark images/markup from explanations or prompts
    .replace(/\[IMAGE:\s*https?:\/\/[^\]]+\]/gi, ' ')
    // Remove markdown bold around standalone headings/instructions; quote inline targets when flagged
    .replace(/^[ \t]*\*\*([^*\n]+)\*\*[ \t]*$/gm, '$1')
    .replace(/\*\*([^*\n]{1,160}?)\*\*/g, (_, inner: string) =>
      quoteInlineBold ? `“${inner.trim()}”` : inner
    )
    .replace(/\*\*/g, '')
    // Unwrap markdown __underline__ / ___bold-italic___ BEFORE converting standalone ____ blanks
    .replace(/_{2,3}---_{2,3}/g, '\n')
    .replace(/---+/g, ' — ')
    .replace(
      /(?<!_)_{2,3}\s*([A-Za-z0-9“"'(][^_\n]{0,110}?[A-Za-z0-9.,!?:;)"'”])\s*_{2,3}(?!_)/g,
      (_, inner: string) => (quoteInlineBold ? `“${inner.trim()}”` : inner.trim())
    )
    // Preserve fill-in-the-blank underscores visibly rather than deleting them
    .replace(/_{2,}/g, ' ____ ')
    .replace(/(\b(?:is|are|was|were|equal to)\s+)\./gi, '$1____.')
    .replace(/____\s+([.,?!;:])/g, '____$1')
    // Normalize LaTeX wrappers, simple braces, and symbols before handling nested fractions
    .replace(/\\(?:text|mathrm|mathbf|mathbb)\{([^{}]+)\}/g, '$1')
    .replace(/\\theta/g, 'θ')
    .replace(/\\pi/g, 'π')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\times|\\cdot/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\%/g, '%')
    .replace(/\\degree|\^\\circ|\^\{o\}/gi, '°')
    .replace(/\^\{([^{}\n]{1,6})\}/g, '^$1')
    .replace(/_\{([^{}\n]{1,6})\}/g, '_$1')
    .replace(/(\d|\)|√)\s*times\s*(\d|\(|√)/g, '$1 × $2')
    .replace(/(\d+)\s*\\?over\s*(\d+)/gi, '($1/$2)');

  // Flatten sqrt{...} before frac{...}{...} so √{3} inside frac resolves cleanly
  for (let i = 0; i < 4; i++) {
    const next = s
      .replace(/(?:\\)?sqrt\{([^{}]+)\}/g, '√($1)')
      .replace(/(?:\\)?(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1/$2)')
      .replace(/(?:\\)?(?:d|t)?frac\{([^{}]+)\}([0-9a-zA-Z]+)/g, '($1/$2)');
    if (next === s) break;
    s = next;
  }

  s = s
    .replace(/\$\$/g, '')
    .replace(/\$([^$]{1,80})\$/g, '$1')
    // Collapse accidental duplicate curly quotes without touching normal ASCII quotes
    .replace(/“{2,}/g, '“')
    .replace(/”{2,}/g, '”')
    .replace(/“\s+/g, '“')
    .replace(/\s+”/g, '”')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return s;
}

function cleanSolution(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = normalizeMathAndText(raw, false)
    .replace(/^[ \t]*(?:____|—|-+)[ \t]*$/gm, '')
    .replace(/Shortcut Trick/gi, 'Shortcut Trick:')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.length >= 12 ? cleaned.slice(0, 1200) : null;
}

/**
 * Strict completeness validation: rejects any question that depends on an omitted
 * image, chart, matrix, broken fraction gap, or unattached comprehension passage.
 */
function isCompleteSelfContainedQuestion(
  stemRaw: string,
  stemClean: string,
  optionsRaw: string[],
  optionsClean: string[],
  section?: SscSectionValue,
  conceptTag?: string | null
): boolean {
  if (!stemClean || stemClean.length < 18 || stemClean.length > 2600) return false;
  if (stemRaw.includes('[IMAGE:') || optionsRaw.some((o) => o.includes('[IMAGE:'))) return false;
  if (optionsClean.length !== 4) return false;
  if (optionsClean.some((o) => !o || o.length > 180)) return false;
  if (new Set(optionsClean.map((o) => o.toLowerCase())).size < 4) return false;
  if (/[\u0900-\u097F]/.test(stemClean) || optionsClean.some((o) => /[\u0900-\u097F]/.test(o))) {
    return false;
  }

  // Reject unparsed LaTeX remnants or Google Sheets date-serialization glitches in options
  const badTokenRe = /\\(?:frac|sqrt|times|div|theta|pi|alpha|beta)|\bfrac\{|_{|\^{/;
  if (badTokenRe.test(stemClean) || optionsClean.some((o) => badTokenRe.test(o))) {
    return false;
  }
  if (optionsClean.some((o) => /GMT[+-]|India Standard Time|00:00:00/i.test(o))) {
    return false;
  }

  // Must not start mid-sentence or with stray punctuation
  if (/^[a-z,.)\]:;-]/.test(stemClean)) return false;

  // Reject instruction-only stems that lost their sentence ("Select the most appropriate option in direct speech.")
  if (
    /^(?:Select|Choose) the most appropriate option in (?:direct|indirect|active|passive) (?:speech|voice)\.?\s*$/i.test(
      stemClean
    )
  ) {
    return false;
  }

  // Reject broken math gaps where PDF bitmap equation disappeared ("If , then", "Evaluate : =")
  if (
    /(?:^|\s)(?:If|When|Where|Evaluate|Simplify|Solve|Value of)\s*[,:?=]\s*(?:then|what|find|\?|$)/i.test(
      stemClean
    ) ||
    /\s,\s+(?:then|what is)/i.test(stemClean)
  ) {
    return false;
  }

  const lower = stemClean.toLowerCase();

  // Reject truncated or broken table / match-the-columns scrapes upfront
  if (isBrokenTableOrMatchQuestion(stemRaw, stemClean)) {
    return false;
  }

  // Reject visual / missing diagram / chart / unextractable table questions
  const visualPhrases = [
    'given figure',
    'following figure',
    'above figure',
    'figure below',
    'in the figure',
    'shown below',
    'shown in the figure',
    'figures below',
    'option figure',
    'question figure',
    'mirror image',
    'mirror is placed',
    'water image of the given figure',
    'embedded in',
    'paper is folded',
    'cut and unfolded',
    'positions of a dice',
    'positions of this dice',
    'same dice are shown',
    'bar graph',
    'pie chart',
    'pie-chart',
    'histogram',
    'line graph',
    'given graph',
    'following graph',
    'given chart',
    'venn diagram',
    'adjoining figure',
  ];
  if (visualPhrases.some((p) => lower.includes(p))) return false;

  const tableVisualPhrases = ['given table', 'following table', 'table below', 'below table'];
  if (!hasMarkdownTable(stemClean) && tableVisualPhrases.some((p) => lower.includes(p))) {
    return false;
  }

  // Reject passage/cloze questions that lack an embedded paragraph
  if (
    (lower.includes('the passage') ||
      lower.includes('given passage') ||
      lower.includes('following passage') ||
      lower.includes('above passage') ||
      lower.includes('the author') ||
      lower.includes('above sentences') ||
      lower.includes('given paragraph') ||
      lower.includes('preceding passage') ||
      lower.includes('blank number')) &&
    stemClean.length < 320
  ) {
    return false;
  }

  if (section === 'ENGLISH' && stemClean.length < 340) {
    if (conceptTag && /cloze|comprehension|reading|verbal ability/i.test(conceptTag)) {
      return false;
    }
    const hasStandaloneDirective =
      /\b(select|identify|choose|arrange|sentences of|parts of a sentence|direction|spot|improve|fill in|correct|in the following|sentence with|rewrite|find the|pick|complete|meaning of the|antonym|synonym|spelt|idiom|one-word|passive|active|indirect|direct speech|grammatical|parajumble)\b/i.test(
        stemClean
      );
    if (!hasStandaloneDirective) {
      return false;
    }
  }

  return true;
}

function mapPaperSection(tier: SscTierValue, indexInPaper: number, totalInPaper: number): SscSectionValue | null {
  if (tier === 'TIER_1' && totalInPaper === 100) {
    if (indexInPaper < 25) return 'REASONING';
    if (indexInPaper < 50) return 'GENERAL_AWARENESS';
    if (indexInPaper < 75) return 'QUANT';
    return 'ENGLISH';
  }
  if (tier === 'TIER_2' && totalInPaper >= 145) {
    if (indexInPaper < 30) return 'QUANT';
    if (indexInPaper < 60) return 'REASONING';
    if (indexInPaper < 105) return 'ENGLISH';
    if (indexInPaper < 130) return 'GENERAL_AWARENESS';
    return 'COMPUTER';
  }
  return null;
}

function extractYearFromTitle(text: string): number | null {
  const m = text.match(/\b(201[6-9]|202[0-9])\b/);
  return m ? Number(m[1]) : null;
}

async function extract2025RcPassage(): Promise<SscPoolQuestion[]> {
  const candidates = [
    path.resolve(process.cwd(), '../pyq/2025.pdf'),
    path.resolve(process.cwd(), 'pyq/2025.pdf'),
  ];
  const pdfPath = candidates.find((p) => fs.existsSync(p));
  if (!pdfPath) return [];

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
  const fontsPath = path.resolve(path.dirname(workerPath), '../../standard_fonts');
  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const doc = await pdfjs.getDocument({
    data,
    standardFontDataUrl: pathToFileURL(fontsPath).href + '/',
  }).promise;

  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const byY = new Map<number, { x: number; s: string }[]>();
    for (const it of tc.items as any[]) {
      const s = String(it.str || '').trim();
      if (!s) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      const arr = byY.get(y) || [];
      arr.push({ x: Number(it.transform[4]), s });
      byY.set(y, arr);
    }
    const ys = Array.from(byY.keys()).sort((a, b) => b - a);
    for (const y of ys) {
      lines.push(
        byY
          .get(y)!
          .sort((a, b) => a.x - b.x)
          .map((i) => i.s)
          .join(' ')
      );
    }
  }

  // Locate the English Reading Comprehension block (Que. 96 .. Que. 100)
  const startIdx = lines.findIndex((l) => /^Que\.\s*96\b/i.test(l) && /passage/i.test(l));
  if (startIdx < 0) return [];

  const rcLines = lines.slice(startIdx);
  const fullBlock = rcLines.join('\n');
  const q96Match = fullBlock.match(
    /Que\.\s*96\s+(Read the following passage[^\n:]*:[\s\S]+?)(?=How does social media|1\.\s)/i
  );
  if (!q96Match) return [];

  // Split passage paragraphs from Q96's specific question sentence cleanly
  const passageAndQ96 = rcLines
    .slice(0, rcLines.findIndex((l) => /^1\.\s+Promoting/i.test(l)))
    .join('\n')
    .replace(/^Que\.\s*96\s+/i, '')
    .trim();
  const splitIdx = passageAndQ96.lastIndexOf('\n');
  if (splitIdx < 200) return [];
  const rcHeaderAndBody = passageAndQ96
    .slice(0, splitIdx)
    .replace(/\n+/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();

  // Parse each question block (Que. 96 .. Que. 100)
  const blocks: { qNum: number; rawLines: string[] }[] = [];
  let cur: { qNum: number; rawLines: string[] } | null = null;
  for (const l of rcLines) {
    const qm = l.match(/^Que\.\s*(\d+)\s+(.*)$/i);
    if (qm) {
      if (cur) blocks.push(cur);
      cur = { qNum: Number(qm[1]), rawLines: qm[2] ? [qm[2]] : [] };
      continue;
    }
    if (cur) cur.rawLines.push(l);
  }
  if (cur) blocks.push(cur);

  const out: SscPoolQuestion[] = [];
  for (const b of blocks) {
    if (b.qNum < 96 || b.qNum > 100) continue;
    const ansLine = b.rawLines.find((l) => /Correct Option\s*-\s*[1-4]/i.test(l));
    if (!ansLine) continue;
    const ansIdx = Number(ansLine.match(/([1-4])/)![1]) - 1;

    const opts: string[] = [];
    const promptLines: string[] = [];
    for (const l of b.rawLines) {
      if (/Correct Option\s*-/i.test(l)) continue;
      const om = l.match(/^([1-4])\.\s+(.+)$/);
      if (om) {
        opts.push(cleanPdfLigatures(om[2]!).trim());
      } else if (opts.length === 0) {
        promptLines.push(l);
      } else {
        opts[opts.length - 1] = `${opts[opts.length - 1]} ${cleanPdfLigatures(l)}`.trim();
      }
    }

    const qPrompt =
      b.qNum === 96
        ? passageAndQ96.slice(splitIdx + 1).trim()
        : promptLines.join(' ').replace(/[ \t]+/g, ' ').trim();

    if (!qPrompt || opts.length !== 4) continue;
    const cleanPrompt = cleanPdfLigatures(qPrompt);
    const fullStem = `Comprehension:\n${rcHeaderAndBody.replace(
      /^Read the following passage[^:]*:\s*/i,
      'Read the following passage and answer the questions based on the passage :\n'
    )}\n\n${cleanPrompt}`;
    const optsTuple = opts as [string, string, string, string];
    const hash = computeQuestionHash('ENGLISH', fullStem, optsTuple);

    out.push({
      id: `sscq_${hash.slice(0, 16)}`,
      contentHash: hash,
      sourceTier: 'TIER_1',
      section: 'ENGLISH',
      examYear: 2025,
      shiftLabel: '12 Sept 2025 Shift 2',
      questionText: fullStem,
      options: optsTuple,
      correctOptionIndex: ansIdx,
      explanation: null,
      sourceFile: '2025.pdf',
      topicTag: 'Reading Comprehension',
    });
  }
  return out;
}

async function run() {
  const poolFile = resolvePoolFilePath();

  // 1. Preserve ONLY validated Comprehension-backed & clean local 2021-2025 questions
  const preservedLocalPassageQs: SscPoolQuestion[] = [];
  if (fs.existsSync(poolFile)) {
    const existingRaw = JSON.parse(await fsPromises.readFile(poolFile, 'utf-8'));
    const existingList: SscPoolQuestion[] = Array.isArray(existingRaw)
      ? existingRaw
      : existingRaw.questions || [];
    for (const q of existingList) {
      if (
        q.sourceFile &&
        ['2021.pdf', '2022.pdf', '2023.pdf', '2024.pdf'].includes(q.sourceFile) &&
        q.questionText.startsWith('Comprehension:') &&
        isCompleteSelfContainedQuestion(q.questionText, q.questionText, q.options, q.options)
      ) {
        const cleanedStem = cleanPdfLigatures(q.questionText);
        const cleanedOpts = q.options.map((o) => cleanPdfLigatures(o)) as [
          string,
          string,
          string,
          string,
        ];
        const newHash = computeQuestionHash(q.section, cleanedStem, cleanedOpts);
        preservedLocalPassageQs.push({
          ...q,
          id: `sscq_${newHash.slice(0, 16)}`,
          contentHash: newHash,
          questionText: cleanedStem,
          options: cleanedOpts,
        });
      }
    }
  }
  const rc2025 = await extract2025RcPassage();
  preservedLocalPassageQs.push(...rc2025);
  console.log(
    `Preserved ${preservedLocalPassageQs.length} full-passage Comprehension/RC Qs from local PDFs (${rc2025.length} from 2025.pdf).`
  );

  // 2. Discover Tier-I & Tier-II official paper paths from akarohitmishra/ssc-all-exam
  console.log('Fetching official SSC-CGL paper index from akarohitmishra/ssc-all-exam...');
  const tree = await fetchJson<{ tree: { path: string; type: string }[] }>(
    'https://api.github.com/repos/akarohitmishra/ssc-all-exam/git/trees/main?recursive=1'
  );
  const allCglJson = tree.tree
    .filter((x) => x.type === 'blob' && x.path.startsWith('all-exam/SSC-CGL/') && x.path.endsWith('.json'))
    .map((x) => x.path);

  const tier2Paths = allCglJson.filter((p) => p.includes('Previous_Year_Paper_Tier_II'));
  // Select diverse Tier-I papers across 2022, 2023, 2024, 2025 (up to 9 shifts per year = ~36 papers)
  const pickYearSample = (yearToken: string, maxCount: number) => {
    const matching = allCglJson.filter(
      (p) => p.includes(`Previous_Year_Paper_Tier_I/${yearToken}/`)
    );
    if (matching.length <= maxCount) return matching;
    const step = matching.length / maxCount;
    return Array.from({ length: maxCount }, (_, i) => matching[Math.floor(i * step)]!);
  };

  const selectedPapers: { tier: SscTierValue; repoPath: string }[] = [
    ...tier2Paths.map((p) => ({ tier: 'TIER_2' as SscTierValue, repoPath: p })),
    ...pickYearSample('2025', 10).map((p) => ({ tier: 'TIER_1' as SscTierValue, repoPath: p })),
    ...pickYearSample('2024', 10).map((p) => ({ tier: 'TIER_1' as SscTierValue, repoPath: p })),
    ...pickYearSample('2023', 8).map((p) => ({ tier: 'TIER_1' as SscTierValue, repoPath: p })),
    ...pickYearSample('2022', 8).map((p) => ({ tier: 'TIER_1' as SscTierValue, repoPath: p })),
  ];

  console.log(
    `Fetching ${selectedPapers.length} official papers (${tier2Paths.length} Tier-II + ${selectedPapers.length - tier2Paths.length} Tier-I)...`
  );

  const collected: SscPoolQuestion[] = [...preservedLocalPassageQs];

  // Parallel batch download (8 at a time)
  for (let i = 0; i < selectedPapers.length; i += 8) {
    const batch = selectedPapers.slice(i, i + 8);
    const papers = await Promise.all(
      batch.map(async (item) => {
        try {
          const url = `https://raw.githubusercontent.com/akarohitmishra/ssc-all-exam/main/${item.repoPath}`;
          const data: any = await fetchJson(url);
          return { ...item, data };
        } catch {
          return null;
        }
      })
    );

    for (const entry of papers) {
      if (!entry?.data?.questions || !Array.isArray(entry.data.questions)) continue;
      const qs = entry.data.questions as any[];
      const paperTitle = String(entry.data.title || path.basename(entry.repoPath, '.json'));
      const examYear = extractYearFromTitle(paperTitle) || extractYearFromTitle(entry.repoPath);

      for (let qIdx = 0; qIdx < qs.length; qIdx++) {
        const q = qs[qIdx];
        const sec = mapPaperSection(entry.tier, qIdx, qs.length);
        if (!sec) continue;
        if (!Array.isArray(q.options) || q.options.length !== 4) continue;

        const rawStem = String(q.question || '');
        const quoteTargets = /\b(?:highlighted|bold|underlined|bracketed|italicised|italicized)\b/i.test(
          rawStem
        );
        const rawOpts = q.options.map((o: any) => String(o?.text ?? o ?? ''));
        const cleanStem = normalizeEmbeddedTables(normalizeMathAndText(rawStem, quoteTargets));
        const cleanOpts = rawOpts.map((o: string) => normalizeMathAndText(o, false));
        const conceptTag = q.concept ? String(q.concept).trim() : null;

        if (
          !isCompleteSelfContainedQuestion(
            rawStem,
            cleanStem,
            rawOpts,
            cleanOpts,
            sec,
            conceptTag
          )
        ) {
          continue;
        }

        const corr = Number(q.correct);
        if (!Number.isInteger(corr) || corr < 1 || corr > 4) continue;
        const ansIdx = corr - 1;

        const optsTuple = cleanOpts as [string, string, string, string];
        const hash = computeQuestionHash(sec, cleanStem, optsTuple);

        collected.push({
          id: `sscq_${hash.slice(0, 16)}`,
          contentHash: hash,
          sourceTier: entry.tier,
          section: sec,
          examYear,
          shiftLabel: paperTitle.replace(/\s*\(Held On:[^)]+\)/i, '').trim(),
          questionText: cleanStem,
          options: optsTuple,
          correctOptionIndex: ansIdx,
          explanation: cleanSolution(q.solution),
          sourceFile: `official-online:${path.basename(entry.repoPath)}`,
          topicTag: q.concept ? String(q.concept).trim() : null,
        });
      }
    }
  }

  // 3. Supplement with clean curated bilingual questions from raghavendra-exp/ssc-master-india (especially Tier-2 Computer + bilingual Hindi!)
  const masterFiles: { file: string; section: SscSectionValue }[] = [
    { file: 'questions-computer.json', section: 'COMPUTER' },
    { file: 'questions-quant.json', section: 'QUANT' },
    { file: 'questions-reasoning.json', section: 'REASONING' },
    { file: 'questions-english.json', section: 'ENGLISH' },
    { file: 'questions-ga.json', section: 'GENERAL_AWARENESS' },
  ];

  for (const mf of masterFiles) {
    try {
      const url = `https://raw.githubusercontent.com/raghavendra-exp/ssc-master-india/main/public/data/questions/${mf.file}`;
      const rows = await fetchJson<any[]>(url);
      for (const r of rows) {
        const stemRaw = String(r.question?.en || r.question || '');
        const hiStem = r.question?.hi ? normalizeMathAndText(String(r.question.hi)) : null;
        const optEn = r.options?.en || (Array.isArray(r.options) ? r.options : []);
        if (!Array.isArray(optEn) || optEn.length !== 4) continue;

        const cleanStem = normalizeEmbeddedTables(
          normalizeMathAndText(
            stemRaw,
            /\b(?:highlighted|bold|underlined|bracketed)\b/i.test(stemRaw)
          )
        );
        const rawOptStrs = optEn.map((o: any) => String(o));
        const cleanOpts = rawOptStrs.map((o: string) => normalizeMathAndText(o, false));
        const conceptTag = r.topic ? String(r.topic) : r.chapter ? String(r.chapter) : null;
        if (
          !isCompleteSelfContainedQuestion(
            stemRaw,
            cleanStem,
            rawOptStrs,
            cleanOpts,
            mf.section,
            conceptTag
          )
        ) {
          continue;
        }

        const ansRaw = Number(r.answer);
        const ansIdx = ansRaw >= 1 && ansRaw <= 4 ? ansRaw - 1 : ansRaw >= 0 && ansRaw <= 3 ? ansRaw : -1;
        if (ansIdx < 0 || ansIdx > 3) continue;

        const tier: SscTierValue = /tier[-\s]?ii|tier[-\s]?2|mains/i.test(String(r.stage || ''))
          ? 'TIER_2'
          : 'TIER_1';
        const optsTuple = cleanOpts as [string, string, string, string];
        const hash = computeQuestionHash(mf.section, cleanStem, optsTuple);

        collected.push({
          id: `sscq_${hash.slice(0, 16)}`,
          contentHash: hash,
          sourceTier: tier,
          section: mf.section,
          examYear: Number(r.year) || 2024,
          shiftLabel: `SSC CGL ${r.year || 2024} ${tier === 'TIER_2' ? 'Tier-II' : 'Tier-I'}`,
          questionText: cleanStem,
          questionTextHi: hiStem,
          options: optsTuple,
          correctOptionIndex: ansIdx,
          explanation: cleanSolution(r.explanation?.en || r.explanation),
          sourceFile: `curated-online:${mf.file}`,
          topicTag: r.topic ? String(r.topic) : r.chapter ? String(r.chapter) : null,
        });
      }
    } catch (err: any) {
      console.warn(`Skipped ${mf.file}: ${err?.message}`);
    }
  }

  // Deduplicate by contentHash cleanly
  const dedup = new Map<string, SscPoolQuestion>();
  for (const q of collected) {
    const prev = dedup.get(q.contentHash);
    if (!prev) {
      dedup.set(q.contentHash, q);
    } else if (!prev.explanation && q.explanation) {
      dedup.set(q.contentHash, q);
    }
  }

  const finalBank = Array.from(dedup.values()).map((q) => {
    const passageMeta = parseEnglishPassageQuestion(q.questionText, q.section);
    if (!passageMeta) return q;
    return {
      ...q,
      topicTag: passageMeta.topicTag,
      passageId: passageMeta.passageId,
      passageText: passageMeta.passageText,
      passagePrompt: passageMeta.passagePrompt,
    };
  });
  const countsBySection: Record<string, number> = {};
  const countsByTier: Record<string, number> = {};
  let englishPassageCount = 0;
  const passageSetIds = new Set<string>();
  for (const q of finalBank) {
    countsBySection[q.section] = (countsBySection[q.section] || 0) + 1;
    countsByTier[q.sourceTier] = (countsByTier[q.sourceTier] || 0) + 1;
    if (q.section === 'ENGLISH' && q.passageId) {
      englishPassageCount++;
      passageSetIds.add(q.passageId);
    }
  }

  console.log(`\nTotal verified complete PYQs: ${finalBank.length}`);
  console.log('By Section:', countsBySection);
  console.log(
    `English Segregated: standalone=${(countsBySection.ENGLISH || 0) - englishPassageCount}, passageQuestions=${englishPassageCount} (${passageSetIds.size} sets)`
  );
  console.log('By Tier:', countsByTier);

  await fsPromises.mkdir(path.dirname(poolFile), { recursive: true });
  await fsPromises.writeFile(
    poolFile,
    JSON.stringify(
      {
        version: '2.1',
        generatedAt: new Date().toISOString(),
        totalQuestions: finalBank.length,
        countsBySection,
        englishBreakdown: {
          standalone: (countsBySection.ENGLISH || 0) - englishPassageCount,
          passageQuestions: englishPassageCount,
          passageSets: passageSetIds.size,
        },
        questions: finalBank,
      },
      null,
      2
    ),
    'utf-8'
  );

  // Replace database pool cleanly & sync in 500-row batches
  await prisma.sscQuestion.deleteMany({});
  for (let i = 0; i < finalBank.length; i += 500) {
    const slice = finalBank.slice(i, i + 500);
    await prisma.sscQuestion.createMany({
      data: slice.map((q) => ({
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
  }

  console.log(`Synced ${finalBank.length} complete SSC CGL PYQs to ${poolFile} & Neon PostgreSQL.`);
  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error('Online SSC PYQ fetch failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
