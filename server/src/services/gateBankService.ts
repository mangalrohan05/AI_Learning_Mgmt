import fs from 'fs';
import path from 'path';
import { prisma } from '../lib/prisma';
import {
  GATE_FULL_PATTERN,
  GATE_STREAM_INFO,
  GateQuestionTypeValue,
  GateStreamValue,
} from '../lib/gateConstants';
import { DrawnGateSection, GatePoolQuestion } from '../lib/gateScoring';
import { fisherYatesShuffle } from './sscBankService';
import { toPaginatedResult } from '../lib/pagination';
import { MAX_PAGE_LIMIT } from '../config/constants';
import { logger } from '../lib/logger';

export interface SanitizedGateQuestion {
  id: string;
  stream: GateStreamValue;
  subject: string;
  topic: string | null;
  examYear: number | null;
  paperCode: string | null;
  shiftLabel: string | null;
  questionType: GateQuestionTypeValue;
  marks: number;
  negativeMarks: number;
  questionText: string;
  options: string[];
}

export interface GateBankQueryOptions {
  stream?: GateStreamValue | 'ALL';
  subject?: string;
  questionType?: GateQuestionTypeValue | 'ALL';
  marks?: number | 'ALL';
  year?: number | 'ALL';
  search?: string;
  page?: number;
  limit?: number;
}

export interface GatePaperSummary {
  paperCode: string;
  stream: GateStreamValue;
  examYear: number | null;
  shiftLabel: string;
  questionCount: number;
  totalMarks: number;
  mcqCount: number;
  msqCount: number;
  natCount: number;
}

export function resolveGatePoolFilePath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data/gate-question-pool.json'),
    path.resolve(process.cwd(), 'server/data/gate-question-pool.json'),
    path.resolve(__dirname, '../../data/gate-question-pool.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0]!;
}

export class GateBankService {
  private allQuestions: GatePoolQuestion[] = [];
  private byId = new Map<string, GatePoolQuestion>();
  private byStream = new Map<GateStreamValue, GatePoolQuestion[]>();
  private loaded = false;
  private syncedToDb = false;

  public loadFromDisk(force = false): GatePoolQuestion[] {
    if (this.loaded && !force) return this.allQuestions;

    const poolPath = resolveGatePoolFilePath();
    if (!fs.existsSync(poolPath)) {
      this.allQuestions = [];
      this.byId.clear();
      this.byStream.set('CSE', []);
      this.byStream.set('DA', []);
      this.loaded = true;
      return [];
    }

    const raw = fs.readFileSync(poolPath, 'utf-8');
    const parsed = JSON.parse(raw) as { questions?: GatePoolQuestion[] } | GatePoolQuestion[];
    const rows = Array.isArray(parsed) ? parsed : parsed.questions || [];

    this.setQuestionsInMemory(rows);
    logger.info(
      { count: this.allQuestions.length, poolPath },
      'Loaded GATE CSE/DA PYQ question pool into memory'
    );
    return this.allQuestions;
  }

  public setQuestionsInMemory(rows: GatePoolQuestion[]) {
    this.allQuestions = [];
    this.byId.clear();
    this.byStream.set('CSE', []);
    this.byStream.set('DA', []);

    const seen = new Set<string>();
    for (const row of rows) {
      if (!row?.id || !row?.questionText) continue;
      if (row.stream !== 'CSE' && row.stream !== 'DA') continue;
      if (seen.has(row.id)) continue;
      seen.add(row.id);

      this.allQuestions.push(row);
      this.byId.set(row.id, row);
      this.byStream.get(row.stream)!.push(row);
    }
    this.loaded = true;
  }

  public async ensureLoadedAndSynced(): Promise<void> {
    this.loadFromDisk();

    if (this.allQuestions.length === 0) {
      const dbRows = await prisma.gateQuestion.findMany();
      if (dbRows.length > 0) {
        this.setQuestionsInMemory(
          dbRows.map((q) => ({
            id: q.id,
            contentHash: q.contentHash,
            stream: q.stream as GateStreamValue,
            subject: q.subject,
            topic: q.topic,
            examYear: q.examYear,
            paperCode: q.paperCode,
            shiftLabel: q.shiftLabel,
            questionType: q.questionType as GateQuestionTypeValue,
            marks: q.marks,
            negativeMarks: q.negativeMarks,
            questionText: q.questionText,
            options: Array.isArray(q.options) ? (q.options as string[]) : [],
            correctOptionIndices: Array.isArray(q.correctOptionIndices)
              ? (q.correctOptionIndices as number[])
              : [],
            natAnswerMin: q.natAnswerMin,
            natAnswerMax: q.natAnswerMax,
            natDisplayAnswer: q.natDisplayAnswer,
            explanation: q.explanation,
            sourceTag: q.sourceTag,
          }))
        );
      }
      this.syncedToDb = true;
      return;
    }

    if (!this.syncedToDb) {
      this.syncedToDb = true;
      await prisma.gateQuestion
        .createMany({
          data: this.allQuestions.map((q) => ({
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
        })
        .catch((err) => {
          logger.warn({ err: err?.message }, 'GATE starter question DB sync deferred');
        });
    }
  }

  public getQuestionById(id: string): GatePoolQuestion | undefined {
    this.loadFromDisk();
    return this.byId.get(id);
  }

  public sanitizeQuestion(q: GatePoolQuestion): SanitizedGateQuestion {
    return {
      id: q.id,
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
      options: q.options,
    };
  }

  public getPoolStats() {
    this.loadFromDisk();
    const byStream: Record<GateStreamValue, number> = { CSE: 0, DA: 0 };
    const byType: Record<GateQuestionTypeValue, number> = { MCQ: 0, MSQ: 0, NAT: 0 };
    const byStreamAndSubject: Record<GateStreamValue, Record<string, number>> = {
      CSE: {},
      DA: {},
    };

    for (const q of this.allQuestions) {
      byStream[q.stream] += 1;
      byType[q.questionType] += 1;
      byStreamAndSubject[q.stream][q.subject] =
        (byStreamAndSubject[q.stream][q.subject] || 0) + 1;
    }

    return {
      totalQuestions: this.allQuestions.length,
      byStream,
      byType,
      byStreamAndSubject,
      streams: GATE_STREAM_INFO,
    };
  }

  public listAvailableYearPapers(stream?: GateStreamValue): GatePaperSummary[] {
    this.loadFromDisk();
    const pool = stream ? this.byStream.get(stream) || [] : this.allQuestions;
    const grouped = new Map<string, GatePoolQuestion[]>();

    for (const q of pool) {
      if (!q.paperCode) continue;
      const key = `${q.stream}::${q.paperCode}`;
      const arr = grouped.get(key) || [];
      arr.push(q);
      grouped.set(key, arr);
    }

    const out: GatePaperSummary[] = [];
    for (const [, qs] of grouped.entries()) {
      if (qs.length < 35) continue; // Only surface complete or near-complete official papers
      const first = qs[0]!;
      out.push({
        paperCode: first.paperCode!,
        stream: first.stream,
        examYear: first.examYear,
        shiftLabel: first.shiftLabel || `GATE ${first.paperCode}`,
        questionCount: qs.length,
        totalMarks: qs.reduce((acc, item) => acc + item.marks, 0),
        mcqCount: qs.filter((item) => item.questionType === 'MCQ').length,
        msqCount: qs.filter((item) => item.questionType === 'MSQ').length,
        natCount: qs.filter((item) => item.questionType === 'NAT').length,
      });
    }

    return out.sort(
      (a, b) => (b.examYear || 0) - (a.examYear || 0) || b.paperCode.localeCompare(a.paperCode)
    );
  }

  public queryQuestionBank(options: GateBankQueryOptions) {
    this.loadFromDisk();
    const streamFilter = options.stream && options.stream !== 'ALL' ? options.stream : null;
    const subjectFilter = options.subject && options.subject !== 'ALL' ? options.subject : null;
    const typeFilter =
      options.questionType && options.questionType !== 'ALL' ? options.questionType : null;
    const marksFilter =
      options.marks && options.marks !== 'ALL' ? Number(options.marks) : null;
    const yearFilter = options.year && options.year !== 'ALL' ? Number(options.year) : null;
    const searchLower = options.search?.trim().toLowerCase() || '';

    const filtered = this.allQuestions.filter((q) => {
      if (streamFilter && q.stream !== streamFilter) return false;
      if (subjectFilter && q.subject !== subjectFilter) return false;
      if (typeFilter && q.questionType !== typeFilter) return false;
      if (marksFilter && q.marks !== marksFilter) return false;
      if (yearFilter && q.examYear !== yearFilter) return false;
      if (searchLower) {
        const hay = `${q.questionText}\n${q.subject}\n${q.topic || ''}\n${q.shiftLabel || ''}\n${q.options.join(' ')}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort(
      (a, b) => (b.examYear || 0) - (a.examYear || 0) || a.marks - b.marks || a.id.localeCompare(b.id)
    );

    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.min(MAX_PAGE_LIMIT, Math.max(1, Number(options.limit) || 15));
    const skip = (page - 1) * limit;

    return {
      ...toPaginatedResult(sorted.slice(skip, skip + limit), sorted.length, page, limit),
      stats: this.getPoolStats(),
    };
  }

  private pickUnseenFirst(
    candidates: GatePoolQuestion[],
    count: number,
    usedIds: Set<string>,
    seenHistory: Set<string>
  ): GatePoolQuestion[] {
    const avail = candidates.filter((q) => !usedIds.has(q.id));
    const unseen = fisherYatesShuffle(avail.filter((q) => !seenHistory.has(q.id)));
    const seen = fisherYatesShuffle(avail.filter((q) => seenHistory.has(q.id)));
    const merged = [...unseen, ...seen].slice(0, count);
    for (const q of merged) usedIds.add(q.id);
    return merged;
  }

  /**
   * Draws a balanced official GATE mock paper (10 GA + 55 Technical Core = 65 Qs, 100 Marks),
   * or a chronological official Year Paper, or a focused Subject Drill.
   */
  public drawPaper(options: {
    stream: GateStreamValue;
    mode: 'FULL_MOCK' | 'YEAR_PAPER' | 'SUBJECT_DRILL';
    targetSubject?: string | null;
    targetPaperCode?: string | null;
    questionTypeFilter?: GateQuestionTypeValue | 'ALL';
    excludeQuestionIds?: Set<string>;
  }): {
    sections: DrawnGateSection[];
    durationSeconds: number;
    maxMarks: number;
    title: string;
  } {
    this.loadFromDisk();
    const streamPool = this.byStream.get(options.stream) || [];
    const seenHistory = options.excludeQuestionIds || new Set<string>();
    const usedIds = new Set<string>();

    if (options.mode === 'YEAR_PAPER' && options.targetPaperCode) {
      const paperQs = streamPool.filter((q) => q.paperCode === options.targetPaperCode);
      const gaQs = paperQs
        .filter((q) => q.subject === 'General Aptitude')
        .sort((a, b) => a.marks - b.marks || a.id.localeCompare(b.id));
      const coreQs = paperQs
        .filter((q) => q.subject !== 'General Aptitude')
        .sort((a, b) => a.marks - b.marks || a.id.localeCompare(b.id));

      const sections: DrawnGateSection[] = [];
      if (gaQs.length > 0) {
        sections.push({
          key: 'GA',
          label: 'General Aptitude (GA)',
          questionIds: gaQs.map((q) => q.id),
        });
      }
      if (coreQs.length > 0) {
        sections.push({
          key: 'CORE',
          label:
            options.stream === 'CSE'
              ? 'Core Computer Science & Engineering'
              : 'Core Data Science & AI',
          questionIds: coreQs.map((q) => q.id),
        });
      }

      const allDrawn = [...gaQs, ...coreQs];
      const maxMarks = allDrawn.reduce((sum, q) => sum + q.marks, 0);
      const durationSeconds = Math.max(
        1800,
        Math.round((allDrawn.length / 65) * GATE_FULL_PATTERN.durationSeconds)
      );
      const firstLabel = paperQs[0]?.shiftLabel || `GATE ${options.targetPaperCode}`;
      return {
        sections,
        durationSeconds,
        maxMarks,
        title: `${firstLabel} — Official Shift Mock (${allDrawn.length} Qs / ${maxMarks} Marks)`,
      };
    }

    if (options.mode === 'SUBJECT_DRILL') {
      const subj = options.targetSubject || 'General Aptitude';
      let candidates = streamPool.filter((q) => q.subject === subj);
      if (options.questionTypeFilter && options.questionTypeFilter !== 'ALL') {
        candidates = candidates.filter((q) => q.questionType === options.questionTypeFilter);
      }
      const picked = this.pickUnseenFirst(candidates, 20, usedIds, seenHistory);
      picked.sort((a, b) => a.marks - b.marks);
      const maxMarks = picked.reduce((sum, q) => sum + q.marks, 0);
      return {
        sections: [
          {
            key: subj === 'General Aptitude' ? 'GA' : 'CORE',
            label: `${subj} Drill`,
            questionIds: picked.map((q) => q.id),
          },
        ],
        durationSeconds: Math.max(900, picked.length * 150),
        maxMarks,
        title: `GATE ${options.stream} · ${subj} Practice (${picked.length} Qs)`,
      };
    }

    // FULL_MOCK: Official 10 GA (5x1m + 5x2m = 15m) + 55 CORE (25x1m + 30x2m = 85m)
    const gaPool = streamPool.filter((q) => q.subject === 'General Aptitude');
    const ga1 = this.pickUnseenFirst(
      gaPool.filter((q) => q.marks === 1),
      5,
      usedIds,
      seenHistory
    );
    const ga2 = this.pickUnseenFirst(
      gaPool.filter((q) => q.marks === 2),
      5,
      usedIds,
      seenHistory
    );
    const gaRemainingNeeded = 10 - (ga1.length + ga2.length);
    const gaExtra =
      gaRemainingNeeded > 0
        ? this.pickUnseenFirst(gaPool, gaRemainingNeeded, usedIds, seenHistory)
        : [];
    const finalGa = [...ga1, ...ga2, ...gaExtra].sort((a, b) => a.marks - b.marks);

    const corePool = streamPool.filter((q) => q.subject !== 'General Aptitude');
    const core1 = this.pickUnseenFirst(
      corePool.filter((q) => q.marks === 1),
      25,
      usedIds,
      seenHistory
    );
    const core2 = this.pickUnseenFirst(
      corePool.filter((q) => q.marks === 2),
      30,
      usedIds,
      seenHistory
    );
    const coreRemainingNeeded = 55 - (core1.length + core2.length);
    const coreExtra =
      coreRemainingNeeded > 0
        ? this.pickUnseenFirst(corePool, coreRemainingNeeded, usedIds, seenHistory)
        : [];
    const finalCore = [...core1, ...core2, ...coreExtra].sort((a, b) => a.marks - b.marks);

    const totalQs = [...finalGa, ...finalCore];
    const maxMarks = totalQs.reduce((sum, q) => sum + q.marks, 0);

    return {
      sections: [
        {
          key: 'GA',
          label: 'General Aptitude (GA)',
          questionIds: finalGa.map((q) => q.id),
        },
        {
          key: 'CORE',
          label:
            options.stream === 'CSE'
              ? 'Computer Science & Information Technology'
              : 'Data Science & Artificial Intelligence',
          questionIds: finalCore.map((q) => q.id),
        },
      ],
      durationSeconds: GATE_FULL_PATTERN.durationSeconds,
      maxMarks,
      title: `GATE ${options.stream} Full-Length Mock (${totalQs.length} Qs / ${maxMarks} Marks)`,
    };
  }
}

export const gateBankService = new GateBankService();
