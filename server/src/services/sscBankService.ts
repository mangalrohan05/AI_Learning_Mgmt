import crypto from 'crypto';
import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import mammoth from 'mammoth';
import { prisma } from '../lib/prisma';
import { SscSectionValue, SscTierValue } from '../lib/sscConstants';
import { logger } from '../lib/logger';

export interface SscPoolQuestion {
  id: string;
  contentHash: string;
  sourceTier: SscTierValue;
  section: SscSectionValue;
  examYear: number | null;
  shiftLabel: string | null;
  questionText: string;
  questionTextHi?: string | null;
  imageUrl?: string | null;
  options: [string, string, string, string];
  correctOptionIndex: number; // 0..3
  explanation?: string | null;
  sourceFile?: string | null;
  topicTag?: string | null;
}

export interface SanitizedSscQuestion {
  id: string;
  section: SscSectionValue;
  examYear: number | null;
  shiftLabel: string | null;
  questionText: string;
  questionTextHi?: string | null;
  imageUrl?: string | null;
  options: [string, string, string, string];
  topicTag?: string | null;
}

export interface DrawnPaperSection {
  key: string;
  label: string;
  section: SscSectionValue;
  moduleName: string;
  marksPositive: number;
  marksNegative: number;
  sectionTimeSeconds: number | null;
  timerGroupKey?: string;
  qualifyingOnly?: boolean;
  questionIds: string[];
}

export function computeQuestionHash(
  section: SscSectionValue,
  questionText: string,
  options: string[]
): string {
  const normalized = `${section}|${questionText.trim().toLowerCase().replace(/\s+/g, ' ')}|${options
    .map((o) => o.trim().toLowerCase().replace(/\s+/g, ' '))
    .join('|')}`;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Unbiased Fisher-Yates shuffle returning a new array.
 */
export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

const VALID_SECTIONS = new Set<SscSectionValue>([
  'REASONING',
  'GENERAL_AWARENESS',
  'QUANT',
  'ENGLISH',
  'COMPUTER',
]);

export function resolvePoolFilePath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data/ssc-question-pool.json'),
    path.resolve(process.cwd(), 'server/data/ssc-question-pool.json'),
    path.resolve(__dirname, '../../data/ssc-question-pool.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0]!;
}

export class SscBankService {
  private allQuestions: SscPoolQuestion[] = [];
  private byId = new Map<string, SscPoolQuestion>();
  private bySection = new Map<SscSectionValue, SscPoolQuestion[]>();
  private loaded = false;
  private syncedToDb = false;

  public loadFromDisk(force = false): SscPoolQuestion[] {
    if (this.loaded && !force) return this.allQuestions;

    const poolPath = resolvePoolFilePath();
    if (!fs.existsSync(poolPath)) {
      this.allQuestions = [];
      this.byId.clear();
      this.bySection.clear();
      this.loaded = true;
      return [];
    }

    const raw = fs.readFileSync(poolPath, 'utf-8');
    const parsed = JSON.parse(raw) as { questions?: SscPoolQuestion[] } | SscPoolQuestion[];
    const rows = Array.isArray(parsed) ? parsed : parsed.questions || [];

    this.setQuestionsInMemory(rows);
    this.loaded = true;
    logger.info(
      { count: this.allQuestions.length, poolPath },
      'Loaded SSC CGL PYQ question pool into memory'
    );
    return this.allQuestions;
  }

  public setQuestionsInMemory(rows: SscPoolQuestion[]) {
    this.allQuestions = [];
    this.byId.clear();
    this.bySection.clear();
    for (const s of VALID_SECTIONS) this.bySection.set(s, []);

    const seenHashes = new Set<string>();
    for (const row of rows) {
      if (
        !row?.questionText ||
        !Array.isArray(row.options) ||
        row.options.length !== 4 ||
        !VALID_SECTIONS.has(row.section)
      ) {
        continue;
      }
      const hash = row.contentHash || computeQuestionHash(row.section, row.questionText, row.options);
      if (seenHashes.has(hash)) continue;
      seenHashes.add(hash);

      const normalized: SscPoolQuestion = {
        ...row,
        id: row.id || `sscq_${hash.slice(0, 16)}`,
        contentHash: hash,
        correctOptionIndex: Math.min(3, Math.max(0, Number(row.correctOptionIndex) || 0)),
      };

      this.allQuestions.push(normalized);
      this.byId.set(normalized.id, normalized);
      this.bySection.get(normalized.section)!.push(normalized);
    }
    this.loaded = true;
  }

  public async ensureLoadedAndSynced(): Promise<void> {
    this.loadFromDisk();

    if (this.allQuestions.length === 0) {
      // Fallback: hydrate from Postgres if JSON pool wasn't present on disk
      const dbRows = await prisma.sscQuestion.findMany();
      if (dbRows.length > 0) {
        this.setQuestionsInMemory(
          dbRows.map((q) => ({
            id: q.id,
            contentHash: q.contentHash,
            sourceTier: q.sourceTier as SscTierValue,
            section: q.section as SscSectionValue,
            examYear: q.examYear,
            shiftLabel: q.shiftLabel,
            questionText: q.questionText,
            questionTextHi: q.questionTextHi,
            imageUrl: q.imageUrl,
            options: (q.options as [string, string, string, string]) || ['', '', '', ''],
            correctOptionIndex: q.correctOptionIndex,
            explanation: q.explanation,
            sourceFile: q.sourceFile,
            topicTag: q.topicTag,
          }))
        );
      }
      this.syncedToDb = true;
      return;
    }

    if (!this.syncedToDb) {
      this.syncedToDb = true;
      // Non-blocking / quick idempotent sync so SscQuestion relational table mirrors pool
      await prisma.sscQuestion
        .createMany({
          data: this.allQuestions.map((q) => ({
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
        })
        .catch((err) => {
          logger.warn({ err: err?.message }, 'SSC starter question DB sync deferred cleanly');
        });
    }
  }

  public getQuestionById(id: string): SscPoolQuestion | undefined {
    this.loadFromDisk();
    return this.byId.get(id);
  }

  public sanitizeQuestion(q: SscPoolQuestion): SanitizedSscQuestion {
    return {
      id: q.id,
      section: q.section,
      examYear: q.examYear,
      shiftLabel: q.shiftLabel,
      questionText: q.questionText,
      questionTextHi: q.questionTextHi || null,
      imageUrl: q.imageUrl || null,
      options: q.options,
      topicTag: q.topicTag || null,
    };
  }

  public getPoolStats() {
    this.loadFromDisk();
    const bySectionCounts: Record<SscSectionValue, number> = {
      REASONING: this.bySection.get('REASONING')?.length || 0,
      GENERAL_AWARENESS: this.bySection.get('GENERAL_AWARENESS')?.length || 0,
      QUANT: this.bySection.get('QUANT')?.length || 0,
      ENGLISH: this.bySection.get('ENGLISH')?.length || 0,
      COMPUTER: this.bySection.get('COMPUTER')?.length || 0,
    };
    const tier1SourceCount = this.allQuestions.filter((q) => q.sourceTier === 'TIER_1').length;
    const tier2SourceCount = this.allQuestions.filter((q) => q.sourceTier === 'TIER_2').length;
    const sampleOnly = this.allQuestions.some((q) =>
      String(q.sourceFile || '').includes('starter-pyq-bank')
    );

    return {
      totalQuestions: this.allQuestions.length,
      bySection: bySectionCounts,
      bySourceTier: {
        TIER_1: tier1SourceCount,
        TIER_2: tier2SourceCount,
      },
      tier1TargetCount: 100,
      tier2TargetCount: 150,
      tier1Ready:
        bySectionCounts.REASONING >= 25 &&
        bySectionCounts.GENERAL_AWARENESS >= 25 &&
        bySectionCounts.QUANT >= 25 &&
        bySectionCounts.ENGLISH >= 25,
      tier2Ready:
        bySectionCounts.QUANT >= 30 &&
        bySectionCounts.REASONING >= 30 &&
        bySectionCounts.ENGLISH >= 45 &&
        bySectionCounts.GENERAL_AWARENESS >= 25 &&
        bySectionCounts.COMPUTER >= 20,
      isStarterBank: sampleOnly && tier1SourceCount + tier2SourceCount <= 200,
    };
  }

  /**
   * Randomly draws up to `count` unique questions from the entire ingested section pool.
   * Prioritizes preferred tier & unseen questions before shuffling seen items so repeats stay minimal.
   */
  public sampleSectionQuestions(options: {
    section: SscSectionValue;
    count: number;
    preferredTier?: SscTierValue;
    seenIds?: Set<string>;
    unseenFirst?: boolean;
    excludeIds?: Set<string>;
  }): SscPoolQuestion[] {
    this.loadFromDisk();
    const fullBucket = (this.bySection.get(options.section) || []).filter(
      (q) => !options.excludeIds?.has(q.id)
    );
    if (fullBucket.length === 0) return [];

    const seen = options.seenIds || new Set<string>();
    const unseenFirst = options.unseenFirst !== false;

    const picked: SscPoolQuestion[] = [];
    const usedIds = new Set<string>();

    const takeFrom = (candidates: SscPoolQuestion[]) => {
      if (picked.length >= options.count) return;
      const shuffled = fisherYatesShuffle(candidates);
      for (const item of shuffled) {
        if (picked.length >= options.count) break;
        if (usedIds.has(item.id)) continue;
        usedIds.add(item.id);
        picked.push(item);
      }
    };

    const preferredMatch = options.preferredTier
      ? fullBucket.filter((q) => q.sourceTier === options.preferredTier)
      : fullBucket;
    const crossTierMatch = options.preferredTier
      ? fullBucket.filter((q) => q.sourceTier !== options.preferredTier)
      : [];

    if (unseenFirst) {
      takeFrom(preferredMatch.filter((q) => !seen.has(q.id)));
      takeFrom(crossTierMatch.filter((q) => !seen.has(q.id)));
      takeFrom(preferredMatch.filter((q) => seen.has(q.id)));
      takeFrom(crossTierMatch.filter((q) => seen.has(q.id)));
    } else {
      takeFrom(preferredMatch);
      takeFrom(crossTierMatch);
    }

    return picked;
  }

  /**
   * Parses raw uploaded/local PYQ text blocks into structured questions.
   * Reused cleanly by CLI ingestion script.
   */
  public static parseTextPyqBlocks(
    rawText: string,
    defaults: {
      sourceTier: SscTierValue;
      defaultSection: SscSectionValue;
      examYear: number | null;
      shiftLabel: string | null;
      sourceFile: string;
    }
  ): SscPoolQuestion[] {
    const results: SscPoolQuestion[] = [];
    let currentSection = defaults.defaultSection;

    const detectSectionHeading = (line: string): SscSectionValue | null => {
      const lower = line.toLowerCase();
      if (/general intelligence|reasoning/.test(lower)) return 'REASONING';
      if (/quantitative|mathematics|mathematical abilities|maths/.test(lower)) return 'QUANT';
      if (/english language|english comprehension/.test(lower)) return 'ENGLISH';
      if (/general awareness|general knowledge|general studies/.test(lower)) return 'GENERAL_AWARENESS';
      if (/computer knowledge|computer proficiency/.test(lower)) return 'COMPUTER';
      return null;
    };

    // Split on common Q markers: Q.1, Q1., Question 1:, etc.
    const lines = rawText.replace(/\r/g, '').split('\n');
    let buffer: string[] = [];

    const flushBlock = (blockLines: string[]) => {
      const text = blockLines.join('\n').trim();
      if (!text) return;

      const optMatch = text.match(
        /(?:^|\n)\s*(?:\(?[Aa1]\)?[.)]\s*)([\s\S]+?)\n\s*(?:\(?[Bb2]\)?[.)]\s*)([\s\S]+?)\n\s*(?:\(?[Cc3]\)?[.)]\s*)([\s\S]+?)\n\s*(?:\(?[Dd4]\)?[.)]\s*)([\s\S]+?)(?:\n\s*(?:Ans(?:wer)?|Correct(?:\s*Answer)?|Key)\s*[:\-]\s*(.+))?$/i
      );
      if (!optMatch) return;

      const firstOptIdx = text.search(/(?:^|\n)\s*\(?[Aa1]\)?[.)]\s*/);
      if (firstOptIdx <= 0) return;

      const qStem = text
        .slice(0, firstOptIdx)
        .replace(/^(?:Q(?:uestion)?\s*\.?\s*\d+[.):\-\s]*|\d+[.)]\s+)/i, '')
        .trim();
      if (qStem.length < 6) return;

      const opts: [string, string, string, string] = [
        optMatch[1]!.trim(),
        optMatch[2]!.trim(),
        optMatch[3]!.trim(),
        optMatch[4]!.split(/\n\s*(?:Ans(?:wer)?|Explanation|Sol)/i)[0]!.trim(),
      ];

      let ansIdx = 0;
      const ansTokenMatch = text.match(/(?:Ans(?:wer)?|Correct(?:\s*Answer)?|Key)\s*[:\-]\s*\(?([A-Da-d1-4])\)?/i);
      if (ansTokenMatch) {
        const tok = ansTokenMatch[1]!.toUpperCase();
        ansIdx = tok === 'B' || tok === '2' ? 1 : tok === 'C' || tok === '3' ? 2 : tok === 'D' || tok === '4' ? 3 : 0;
      }

      const expMatch = text.match(/(?:Explanation|Solution|Sol)\s*[:\-]\s*([\s\S]+)$/i);
      const hash = computeQuestionHash(currentSection, qStem, opts);

      results.push({
        id: `sscq_${hash.slice(0, 16)}`,
        contentHash: hash,
        sourceTier: defaults.sourceTier,
        section: currentSection,
        examYear: defaults.examYear,
        shiftLabel: defaults.shiftLabel,
        questionText: qStem,
        options: opts,
        correctOptionIndex: ansIdx,
        explanation: expMatch ? expMatch[1]!.trim() : null,
        sourceFile: defaults.sourceFile,
      });
    };

    for (const line of lines) {
      if (line.trim().length < 70 && /^(section|part|subject|module)?[\s:_-]*[A-Za-z &]+$/i.test(line.trim())) {
        const maybeSec = detectSectionHeading(line);
        if (maybeSec) {
          flushBlock(buffer);
          buffer = [];
          currentSection = maybeSec;
          continue;
        }
      }

      if (/^(?:Q(?:uestion)?\s*\.?\s*\d+[.):\s]|\d+\.\s+)/i.test(line.trim()) && buffer.length > 0) {
        flushBlock(buffer);
        buffer = [line];
      } else {
        buffer.push(line);
      }
    }
    flushBlock(buffer);
    return results;
  }

  public static async extractFileRawText(filePath: string): Promise<string> {
    const ext = path.extname(filePath).toLowerCase();
    const buffer = await fsPromises.readFile(filePath);
    if (ext === '.txt' || ext === '.md') {
      return buffer.toString('utf-8');
    }
    if (ext === '.docx' || ext === '.doc') {
      const res = await mammoth.extractRawText({ buffer });
      return res.value || '';
    }
    if (ext === '.pdf') {
      const { extractPdfText } = await import('./processingService');
      return await extractPdfText(buffer);
    }
    return '';
  }
}

export const sscBankService = new SscBankService();
