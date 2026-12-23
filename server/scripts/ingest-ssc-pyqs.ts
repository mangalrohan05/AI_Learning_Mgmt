import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import dotenv from 'dotenv';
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
  let dir = path.resolve(process.cwd(), '../pyqs');
  if (!fs.existsSync(dir)) {
    dir = path.resolve(process.cwd(), 'pyqs');
  }
  const replace = args.includes('--replace');
  const useAiFallback = args.includes('--ai') || args.includes('--ocr');

  const dirFlagIdx = args.findIndex((a) => a === '--dir');
  if (dirFlagIdx >= 0 && args[dirFlagIdx + 1]) {
    dir = path.resolve(args[dirFlagIdx + 1]!);
  }

  return { dir, replace, useAiFallback };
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

function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines = csvText.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return [];
  const splitLine = (line: string) => {
    const cells: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };
  const headers = splitLine(lines[0]!).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] || '';
    });
    return obj;
  });
}

function normalizeSectionToken(tok: string, fallback: SscSectionValue): SscSectionValue {
  const lower = tok.toLowerCase();
  if (/reason|gi/.test(lower)) return 'REASONING';
  if (/quant|math|arith|geom|alg/.test(lower)) return 'QUANT';
  if (/eng|comp|gram|vocab/.test(lower)) return lower.includes('computer') ? 'COMPUTER' : 'ENGLISH';
  if (/comp|ms\s|cpu|network/.test(lower)) return 'COMPUTER';
  if (/ga|general|gs|hist|polity|geog|econ|science|gk/.test(lower)) return 'GENERAL_AWARENESS';
  return fallback;
}

async function ingestFolder() {
  const { dir, replace, useAiFallback } = parseArgs();
  const poolFile = resolvePoolFilePath();

  let combined: SscPoolQuestion[] = [];
  if (!replace && fs.existsSync(poolFile)) {
    const existingRaw = JSON.parse(await fsPromises.readFile(poolFile, 'utf-8'));
    combined = Array.isArray(existingRaw) ? existingRaw : existingRaw.questions || [];
  }

  if (!fs.existsSync(dir)) {
    console.error(`PYQ directory not found: ${dir}`);
    console.error('Place your PYQ files inside D:\\Minor\\pyqs (or pass --dir <path>) and re-run.');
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

  const files = await walkFiles(dir);
  console.log(`Found ${files.length} PYQ file(s) in ${dir}`);
  const extractedFromFolder: SscPoolQuestion[] = [];

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    const fileName = path.basename(filePath);
    const meta = inferMetaFromFilename(fileName);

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
          questionTextHi: item.questionTextHi || null,
          imageUrl: item.imageUrl || null,
          options: opts,
          correctOptionIndex: Math.min(3, Math.max(0, Number(item.correctOptionIndex) || 0)),
          explanation: item.explanation || null,
          sourceFile: fileName,
          topicTag: item.topicTag || null,
        });
      }
      continue;
    }

    if (ext === '.csv') {
      const csvText = await fsPromises.readFile(filePath, 'utf-8');
      for (const row of parseCsvRows(csvText)) {
        const qText = row.question || row.question_text || row.stem || '';
        const opts: [string, string, string, string] = [
          row.option_a || row.a || row.opt1 || '',
          row.option_b || row.b || row.opt2 || '',
          row.option_c || row.c || row.opt3 || '',
          row.option_d || row.d || row.opt4 || '',
        ];
        if (!qText || opts.some((o) => !o)) continue;
        const section = normalizeSectionToken(row.section || '', meta.defaultSection);
        const ansTok = (row.answer || row.correct_option || row.correct || 'A').toUpperCase();
        const ansIdx =
          ansTok === 'B' || ansTok === '2' ? 1 : ansTok === 'C' || ansTok === '3' ? 2 : ansTok === 'D' || ansTok === '4' ? 3 : 0;
        const hash = computeQuestionHash(section, qText, opts);
        extractedFromFolder.push({
          id: `sscq_${hash.slice(0, 16)}`,
          contentHash: hash,
          sourceTier: /2/.test(row.tier || '') ? 'TIER_2' : meta.sourceTier,
          section,
          examYear: Number(row.year) || meta.examYear,
          shiftLabel: row.shift || meta.shiftLabel,
          questionText: qText,
          options: opts,
          correctOptionIndex: ansIdx,
          explanation: row.explanation || null,
          sourceFile: fileName,
          topicTag: row.topic || null,
        });
      }
      continue;
    }

    if (['.txt', '.md', '.docx', '.doc', '.pdf'].includes(ext)) {
      const rawText = await SscBankService.extractFileRawText(filePath);
      let parsed = SscBankService.parseTextPyqBlocks(rawText, {
        sourceTier: meta.sourceTier,
        defaultSection: meta.defaultSection,
        examYear: meta.examYear,
        shiftLabel: meta.shiftLabel,
        sourceFile: fileName,
      });

      if (parsed.length === 0 && useAiFallback && rawText.trim().length > 80) {
        console.log(`Using Gemini structured parser fallback for ${fileName}...`);
        const chunks = rawText.match(/[\s\S]{1,9000}/g) || [];
        for (const chunk of chunks.slice(0, 12)) {
          const aiBatch = await invokeStructuredJson(
            'Extract all SSC CGL multiple choice questions with exactly 4 options and the correct 0-based option index.',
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

      console.log(`  Parsed ${parsed.length} questions from ${fileName}`);
      extractedFromFolder.push(...parsed);
    }
  }

  // Merge + deduplicate
  const mapByHash = new Map<string, SscPoolQuestion>();
  for (const q of [...combined, ...extractedFromFolder]) {
    mapByHash.set(q.contentHash, q);
  }
  const finalBank = Array.from(mapByHash.values());

  await fsPromises.mkdir(path.dirname(poolFile), { recursive: true });
  await fsPromises.writeFile(
    poolFile,
    JSON.stringify(
      {
        version: '1.0',
        generatedAt: new Date().toISOString(),
        totalQuestions: finalBank.length,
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

  console.log(`\nSaved ${finalBank.length} total unique questions to ${poolFile} & PostgreSQL SscQuestion.`);
  await prisma.$disconnect();
}

ingestFolder().catch(async (err) => {
  console.error('PYQ ingestion failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
