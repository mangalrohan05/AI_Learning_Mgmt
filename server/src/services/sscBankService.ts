import crypto from 'crypto';
import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import mammoth from 'mammoth';
import { prisma } from '../lib/prisma';
import { SscSectionValue, SscTierValue } from '../lib/sscConstants';
import { toPaginatedResult } from '../lib/pagination';
import { MAX_PAGE_LIMIT } from '../config/constants';
import { logger } from '../lib/logger';

export type SscEnglishFocus = 'MIXED' | 'STANDALONE_ONLY' | 'PASSAGE_ONLY';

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
  passageId?: string | null;
  passageText?: string | null;
  passagePrompt?: string | null;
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
  passageId?: string | null;
  passageText?: string | null;
  passagePrompt?: string | null;
}

export interface SscBankQuestionItem extends SanitizedSscQuestion {
  sourceTier: SscTierValue;
  correctOptionIndex: number;
  explanation: string | null;
}

export interface SscBankQueryOptions {
  section?: SscSectionValue | 'ALL';
  tier?: SscTierValue | 'ALL';
  englishFocus?: 'ALL' | 'STANDALONE_ONLY' | 'PASSAGE_ONLY';
  search?: string;
  page?: number;
  limit?: number;
}

export interface ParsedPassageMeta {
  passageId: string;
  passageText: string;
  passagePrompt: string;
  topicTag: 'Cloze Passage' | 'Reading Comprehension';
  orderHint: number;
}

export function cleanPdfLigatures(text: string): string {
  return String(text || '')
    .replace(/\uFB00/g, 'ff')
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB03/g, 'ffi')
    .replace(/\uFB04/g, 'ffl')
    .replace(/\bfi\s+ll\b/gi, 'fill')
    .replace(/\bfi\s+sh\b/gi, 'fish')
    .replace(/\bfi\s+rst\b/gi, 'first')
    .replace(/\bfi\s+nd\b/gi, 'find')
    .replace(/\bfi\s+ve\b/gi, 'five');
}

/**
 * Splits a self-contained English Cloze or Reading Comprehension question into a shared
 * `passageId` + `passageText` and per-question `passagePrompt` so sets stay grouped and aligned.
 */
export function parseEnglishPassageQuestion(
  questionText: string,
  section: SscSectionValue
): ParsedPassageMeta | null {
  if (section !== 'ENGLISH') return null;
  const cleaned = cleanPdfLigatures(questionText).trim();
  if (cleaned.length < 240) return null;

  // Pattern 1: Cloze passage ("Comprehension:\nIn the following passage ... \n\nSelect the most appropriate...")
  const clozeMatch = cleaned.match(
    /^(?:Comprehension:\s*\n?)?(In the following passage[\s\S]{150,}?)\n+\s*((?:Select|Fill|Choose|Identify)[\s\S]*?(?:blank(?:\s*no\.?)?\s*\d+|most appropriate option)[^\n]*\.?)\s*$/i
  );
  if (clozeMatch) {
    const passageBody = clozeMatch[1]!.replace(/\s*\n\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();
    const promptBody = clozeMatch[2]!.trim();
    const orderMatch = promptBody.match(/blank\s*(?:no\.?\s*)?(\d+)/i);
    const hash = crypto
      .createHash('sha256')
      .update(passageBody.toLowerCase().replace(/\s+/g, ' '))
      .digest('hex');
    return {
      passageId: `psg_${hash.slice(0, 12)}`,
      passageText: passageBody,
      passagePrompt: promptBody,
      topicTag: 'Cloze Passage',
      orderHint: orderMatch ? Number(orderMatch[1]) : 99,
    };
  }

  // Pattern 2: Reading Comprehension ("Read the following/given passage ...:\n<passage>\n\n<question>")
  const rcMatch = cleaned.match(
    /^(?:Comprehension:\s*\n?)?Read the (?:following|given) passage[^\n:]*:\s*\n?([\s\S]{200,}?)\n{2,}\s*([^\n]+)\s*$/i
  );
  if (rcMatch) {
    const passageBody = rcMatch[1]!.replace(/\s*\n\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();
    const promptBody = rcMatch[2]!.trim();
    const hash = crypto
      .createHash('sha256')
      .update(passageBody.toLowerCase().replace(/\s+/g, ' '))
      .digest('hex');
    return {
      passageId: `psg_${hash.slice(0, 12)}`,
      passageText: passageBody,
      passagePrompt: promptBody,
      topicTag: 'Reading Comprehension',
      orderHint: 99,
    };
  }

  return null;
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
  private englishStandalone: SscPoolQuestion[] = [];
  private englishPassageSets = new Map<string, SscPoolQuestion[]>();
  private englishPassageOrderHint = new Map<string, number>();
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
    this.englishStandalone = [];
    this.englishPassageSets.clear();
    this.englishPassageOrderHint.clear();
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
      const cleanStem = cleanPdfLigatures(row.questionText);
      const hash = row.contentHash || computeQuestionHash(row.section, cleanStem, row.options);
      if (seenHashes.has(hash)) continue;
      seenHashes.add(hash);

      const passageMeta = parseEnglishPassageQuestion(cleanStem, row.section);
      const normalized: SscPoolQuestion = {
        ...row,
        questionText: cleanStem,
        id: row.id || `sscq_${hash.slice(0, 16)}`,
        contentHash: hash,
        correctOptionIndex: Math.min(3, Math.max(0, Number(row.correctOptionIndex) || 0)),
        topicTag: passageMeta?.topicTag || row.topicTag || null,
        passageId: passageMeta?.passageId || row.passageId || null,
        passageText: passageMeta?.passageText || row.passageText || null,
        passagePrompt: passageMeta?.passagePrompt || row.passagePrompt || null,
      };

      this.allQuestions.push(normalized);
      this.byId.set(normalized.id, normalized);
      this.bySection.get(normalized.section)!.push(normalized);

      if (normalized.section === 'ENGLISH') {
        if (normalized.passageId) {
          this.englishPassageOrderHint.set(normalized.id, passageMeta?.orderHint ?? 99);
          const group = this.englishPassageSets.get(normalized.passageId) || [];
          group.push(normalized);
          this.englishPassageSets.set(normalized.passageId, group);
        } else {
          this.englishStandalone.push(normalized);
        }
      }
    }

    // Keep questions within each passage set in natural blank/reading order
    for (const [psgId, group] of this.englishPassageSets.entries()) {
      group.sort(
        (a, b) =>
          (this.englishPassageOrderHint.get(a.id) ?? 99) -
          (this.englishPassageOrderHint.get(b.id) ?? 99)
      );
      this.englishPassageSets.set(psgId, group);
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
      passageId: q.passageId || null,
      passageText: q.passageText || null,
      passagePrompt: q.passagePrompt || null,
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
    const passageQuestionsCount = Array.from(this.englishPassageSets.values()).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    const sampleOnly = this.allQuestions.some((q) =>
      String(q.sourceFile || '').includes('starter-pyq-bank')
    );

    return {
      totalQuestions: this.allQuestions.length,
      bySection: bySectionCounts,
      englishBreakdown: {
        standalone: this.englishStandalone.length,
        passageQuestions: passageQuestionsCount,
        passageSets: this.englishPassageSets.size,
      },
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

  private pickUnseenFirstItems(
    bucket: SscPoolQuestion[],
    count: number,
    options: {
      preferredTier?: SscTierValue;
      seenIds: Set<string>;
      unseenFirst: boolean;
      excludeIds?: Set<string>;
    }
  ): SscPoolQuestion[] {
    const filtered = bucket.filter((q) => !options.excludeIds?.has(q.id));
    if (filtered.length === 0 || count <= 0) return [];

    const picked: SscPoolQuestion[] = [];
    const usedIds = new Set<string>();

    const takeFrom = (candidates: SscPoolQuestion[]) => {
      if (picked.length >= count) return;
      const shuffled = fisherYatesShuffle(candidates);
      for (const item of shuffled) {
        if (picked.length >= count) break;
        if (usedIds.has(item.id)) continue;
        usedIds.add(item.id);
        picked.push(item);
      }
    };

    const preferredMatch = options.preferredTier
      ? filtered.filter((q) => q.sourceTier === options.preferredTier)
      : filtered;
    const crossTierMatch = options.preferredTier
      ? filtered.filter((q) => q.sourceTier !== options.preferredTier)
      : [];

    if (options.unseenFirst) {
      takeFrom(preferredMatch.filter((q) => !options.seenIds.has(q.id)));
      takeFrom(crossTierMatch.filter((q) => !options.seenIds.has(q.id)));
      takeFrom(preferredMatch.filter((q) => options.seenIds.has(q.id)));
      takeFrom(crossTierMatch.filter((q) => options.seenIds.has(q.id)));
    } else {
      takeFrom(preferredMatch);
      takeFrom(crossTierMatch);
    }

    return picked;
  }

  private pickPassageSets(
    maxQuestions: number,
    options: {
      seenIds: Set<string>;
      unseenFirst: boolean;
      excludeIds?: Set<string>;
    }
  ): SscPoolQuestion[] {
    if (maxQuestions <= 0 || this.englishPassageSets.size === 0) return [];

    const validSets = Array.from(this.englishPassageSets.values())
      .map((grp) => grp.filter((q) => !options.excludeIds?.has(q.id)))
      .filter((grp) => grp.length > 0 && grp.length <= maxQuestions);

    if (validSets.length === 0) return [];

    const unseenSets = fisherYatesShuffle(
      validSets.filter((grp) => grp.every((q) => !options.seenIds.has(q.id)))
    );
    const seenSets = fisherYatesShuffle(
      validSets.filter((grp) => grp.some((q) => options.seenIds.has(q.id)))
    );
    const orderedSets = options.unseenFirst ? [...unseenSets, ...seenSets] : fisherYatesShuffle(validSets);

    const out: SscPoolQuestion[] = [];
    for (const setGroup of orderedSets) {
      if (out.length + setGroup.length > maxQuestions) continue;
      out.push(...setGroup);
      if (out.length >= maxQuestions) break;
    }
    return out;
  }

  /**
   * Randomly draws up to `count` unique questions from the ingested section pool.
   * For ENGLISH, segregates standalone items from cohesive linked comprehension passage sets:
   * - STANDALONE_ONLY: grammar/vocab/para-jumble/idioms only (zero passages)
   * - PASSAGE_ONLY: complete cohesive passage sets in blank/question order
   * - MIXED (default): standalone items first + 1 linked 5-question passage set at the end (authentic SSC CGL)
   */
  public sampleSectionQuestions(options: {
    section: SscSectionValue;
    count: number;
    preferredTier?: SscTierValue;
    seenIds?: Set<string>;
    unseenFirst?: boolean;
    excludeIds?: Set<string>;
    englishFocus?: SscEnglishFocus;
  }): SscPoolQuestion[] {
    this.loadFromDisk();
    const seen = options.seenIds || new Set<string>();
    const unseenFirst = options.unseenFirst !== false;

    if (options.section === 'ENGLISH') {
      const focus: SscEnglishFocus = options.englishFocus || 'MIXED';
      const exclude = new Set<string>(options.excludeIds || []);

      if (focus === 'STANDALONE_ONLY') {
        return this.pickUnseenFirstItems(this.englishStandalone, options.count, {
          preferredTier: options.preferredTier,
          seenIds: seen,
          unseenFirst,
          excludeIds: exclude,
        });
      }

      if (focus === 'PASSAGE_ONLY') {
        return this.pickPassageSets(options.count, {
          seenIds: seen,
          unseenFirst,
          excludeIds: exclude,
        });
      }

      // MIXED authentic SSC CGL layout: standalone items first, 1 complete passage set (5 Qs) at the end
      let passageBlock: SscPoolQuestion[] = [];
      if (options.count >= 15 && this.englishPassageSets.size > 0) {
        passageBlock = this.pickPassageSets(5, {
          seenIds: seen,
          unseenFirst,
          excludeIds: exclude,
        });
        for (const q of passageBlock) exclude.add(q.id);
      }

      const standaloneTarget = Math.max(0, options.count - passageBlock.length);
      const standaloneItems = this.pickUnseenFirstItems(this.englishStandalone, standaloneTarget, {
        preferredTier: options.preferredTier,
        seenIds: seen,
        unseenFirst,
        excludeIds: exclude,
      });

      const combined = [...standaloneItems, ...passageBlock];
      // Safety top-up if pool was almost exhausted by excludeIds
      if (combined.length < options.count) {
        for (const q of combined) exclude.add(q.id);
        const topUp = this.pickUnseenFirstItems(
          this.bySection.get('ENGLISH') || [],
          options.count - combined.length,
          {
            preferredTier: options.preferredTier,
            seenIds: seen,
            unseenFirst,
            excludeIds: exclude,
          }
        );
        return [...combined, ...topUp];
      }
      return combined;
    }

    const fullBucket = this.bySection.get(options.section) || [];
    return this.pickUnseenFirstItems(fullBucket, options.count, {
      preferredTier: options.preferredTier,
      seenIds: seen,
      unseenFirst,
      excludeIds: options.excludeIds,
    });
  }

  /**
   * Lists questions from the in-memory bank separated by subject/section and tier,
   * supporting English passage vs standalone filtering, search, and pagination.
   */
  public listBankQuestions(options: SscBankQueryOptions = {}) {
    this.loadFromDisk();

    const section = options.section && options.section !== 'ALL' ? options.section : undefined;
    const tier = options.tier && options.tier !== 'ALL' ? options.tier : undefined;
    const englishFocus = options.englishFocus || 'ALL';
    const rawSearch = typeof options.search === 'string' ? options.search.trim().toLowerCase() : '';
    const page = Number.isFinite(Number(options.page)) && Number(options.page) >= 1
      ? Math.floor(Number(options.page))
      : 1;
    const limit = Number.isFinite(Number(options.limit)) && Number(options.limit) >= 1
      ? Math.min(Math.floor(Number(options.limit)), MAX_PAGE_LIMIT)
      : 15;

    const matchesSearch = (q: SscPoolQuestion): boolean => {
      if (!rawSearch) return true;
      const haystack = [
        q.questionText,
        q.passageText || '',
        q.passagePrompt || '',
        q.topicTag || '',
        q.shiftLabel || '',
        q.examYear ? String(q.examYear) : '',
        ...q.options,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(rawSearch);
    };

    const searchMatched = rawSearch
      ? this.allQuestions.filter(matchesSearch)
      : this.allQuestions;

    // Orthogonal facet counts so tier & subject tabs show accurate totals
    const bySection: Record<SscSectionValue | 'ALL', number> = {
      ALL: 0,
      REASONING: 0,
      GENERAL_AWARENESS: 0,
      QUANT: 0,
      ENGLISH: 0,
      COMPUTER: 0,
    };
    const byTier: Record<SscTierValue | 'ALL', number> = {
      ALL: 0,
      TIER_1: 0,
      TIER_2: 0,
    };
    const englishSplit = { standalone: 0, passage: 0 };

    for (const q of searchMatched) {
      if (!tier || q.sourceTier === tier) {
        bySection[q.section] += 1;
        bySection.ALL += 1;
        if (q.section === 'ENGLISH') {
          if (q.passageId) englishSplit.passage += 1;
          else englishSplit.standalone += 1;
        }
      }
      if (!section || q.section === section) {
        byTier[q.sourceTier] += 1;
        byTier.ALL += 1;
      }
    }

    const filtered = searchMatched.filter((q) => {
      if (tier && q.sourceTier !== tier) return false;
      if (section && q.section !== section) return false;
      if (englishFocus === 'PASSAGE_ONLY' && !q.passageId) return false;
      if (englishFocus === 'STANDALONE_ONLY' && q.passageId) return false;
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      // Group linked comprehension sets together in reading/blank order when browsing passages
      if (a.passageId || b.passageId) {
        if (a.passageId && b.passageId) {
          if (a.passageId === b.passageId) {
            return (
              (this.englishPassageOrderHint.get(a.id) ?? 99) -
              (this.englishPassageOrderHint.get(b.id) ?? 99)
            );
          }
          return (b.examYear || 0) - (a.examYear || 0) || a.passageId.localeCompare(b.passageId);
        }
        if (englishFocus === 'ALL' && section === 'ENGLISH') {
          return a.passageId ? 1 : -1;
        }
      }
      return (b.examYear || 0) - (a.examYear || 0) || a.id.localeCompare(b.id);
    });

    const skip = (page - 1) * limit;
    const pageItems: SscBankQuestionItem[] = sorted.slice(skip, skip + limit).map((q) => ({
      ...this.sanitizeQuestion(q),
      sourceTier: q.sourceTier,
      correctOptionIndex: q.correctOptionIndex,
      explanation: q.explanation || null,
    }));

    return {
      ...toPaginatedResult(pageItems, sorted.length, page, limit),
      facets: {
        bySection,
        byTier,
        englishSplit,
      },
    };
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
