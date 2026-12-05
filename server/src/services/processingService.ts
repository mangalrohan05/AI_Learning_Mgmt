import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { pathToFileURL } from 'url';
import path from 'path';
import mammoth from 'mammoth';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { storageProvider } from './storage/localStorageProvider';
import { embedDocuments, extractTextFromScannedPdf } from '../lib/ai';
import { transcribeAudio } from '../lib/transcription';
import { chatCache } from '../lib/chatCache';

export interface PdfPageText {
  page: number;
  text: string;
}

/**
 * Extracts text page-by-page from a PDF buffer using pdfjs-dist (legacy build).
 */
export async function extractPdfPages(buffer: Buffer): Promise<PdfPageText[]> {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

  const fontsPath = path.resolve(path.dirname(workerPath), '../../standard_fonts');
  const standardFontDataUrl = pathToFileURL(fontsPath).href + '/';

  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    standardFontDataUrl,
  });
  const pdf = await loadingTask.promise;

  const pages: PdfPageText[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();

    let lastY: number | null = null;
    let pageText = '';
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || typeof (rawItem as any).str !== 'string') {
        continue;
      }
      const item = rawItem as { str: string; transform: number[] };
      const y =
        Array.isArray(item.transform) && typeof item.transform[5] === 'number'
          ? item.transform[5]
          : null;

      if (lastY !== null && y !== null && Math.abs(lastY - y) > 2) {
        pageText += '\n';
      }
      pageText += item.str;
      if (y !== null) {
        lastY = y;
      }
    }
    const cleanPage = pageText.replace(/\x00/g, '').trim();
    if (cleanPage) {
      pages.push({ page: i, text: cleanPage });
    }
    page.cleanup();
  }

  await pdf.cleanup();
  return pages;
}

export async function extractPdfText(buffer: Buffer): Promise<string> {
  const pages = await extractPdfPages(buffer);
  return pages.map((p) => p.text).join('\n\n');
}

function detectHeading(chunkText: string): string | undefined {
  const lines = chunkText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 3)) {
    if (line.startsWith('#')) {
      return line.replace(/^#+\s*/, '').slice(0, 90);
    }
    if (
      line.length >= 4 &&
      line.length <= 75 &&
      !/[.!?]$/.test(line) &&
      (/^(chapter|unit|module|section|part)\s+\d+/i.test(line) ||
        /^\d+(\.\d+)*\s+[A-Z]/.test(line))
    ) {
      return line;
    }
  }
  return undefined;
}

interface IndexedTextChunk {
  content: string;
  metadata: Record<string, unknown>;
}

async function splitWithMetadata(
  cleanedText: string,
  pages?: PdfPageText[]
): Promise<IndexedTextChunk[]> {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1500,
    chunkOverlap: 200,
  });

  if (pages && pages.length > 0) {
    // Chunk per page when substantial, or preserve page offsets across stitched text
    const spans: { page: number; start: number; end: number }[] = [];
    let cursor = 0;
    const joinedParts: string[] = [];

    for (let i = 0; i < pages.length; i++) {
      const p = pages[i]!;
      const start = cursor;
      joinedParts.push(p.text);
      cursor += p.text.length;
      spans.push({ page: p.page, start, end: cursor });
      if (i < pages.length - 1) {
        cursor += 2; // "\n\n"
      }
    }

    const combined = joinedParts.join('\n\n');
    const rawChunks = await splitter.splitText(combined);

    let searchStart = 0;
    return rawChunks.map((chunk) => {
      const probe = chunk.slice(0, 60);
      let pos = combined.indexOf(probe, Math.max(0, searchStart - 250));
      if (pos === -1) pos = combined.indexOf(probe);
      const startOffset = pos === -1 ? searchStart : pos;
      const endOffset = startOffset + chunk.length;
      searchStart = Math.max(searchStart, startOffset);

      const overlappingPages = spans
        .filter((s) => s.end >= startOffset && s.start <= endOffset)
        .map((s) => s.page);

      const meta: Record<string, unknown> = {};
      if (overlappingPages.length > 0) {
        meta.page = overlappingPages[0];
        meta.pageStart = overlappingPages[0];
        meta.pageEnd = overlappingPages[overlappingPages.length - 1];
      }
      const heading = detectHeading(chunk);
      if (heading) meta.heading = heading;

      return { content: chunk, metadata: meta };
    });
  }

  const rawChunks = await splitter.splitText(cleanedText);
  return rawChunks.map((chunk) => {
    const heading = detectHeading(chunk);
    return {
      content: chunk,
      metadata: heading ? { heading } : {},
    };
  });
}

function parseOcrPageMarkers(ocrText: string): PdfPageText[] | undefined {
  const parts = ocrText.split(/---\s*Page\s+(\d+)\s*---/i);
  if (parts.length < 3) return undefined;
  const pages: PdfPageText[] = [];
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const pageNum = Number(parts[i]);
    const text = (parts[i + 1] || '').trim();
    if (Number.isFinite(pageNum) && text) {
      pages.push({ page: pageNum, text });
    }
  }
  return pages.length > 0 ? pages : undefined;
}

export class ProcessingService {
  /**
   * Extracts text (with OCR fallback for scanned PDFs), splits into chunks with page/heading
   * metadata, computes embeddings, tracks coverage, and persists batches into Postgres.
   */
  public async processMaterial(materialId: string): Promise<void> {
    const material = await prisma.material.findUnique({
      where: { id: materialId },
    });

    if (!material) {
      console.warn(`[ProcessingService] Material not found: ${materialId}`);
      return;
    }

    try {
      // 1. Read file buffer from storage (with transcript fallback when ephemeral storage resets)
      let buffer: Buffer;
      try {
        buffer = await storageProvider.read(material.storagePath);
      } catch (readErr) {
        if (material.transcript) {
          buffer = Buffer.from(material.transcript, 'utf-8');
        } else {
          throw readErr;
        }
      }

      // 2. Extract text according to material type
      let extractedText = '';
      let pdfPages: PdfPageText[] | undefined;

      switch (material.type) {
        case 'AUDIO': {
          extractedText = await transcribeAudio(buffer, material.name, material.mimeType);
          break;
        }
        case 'PDF': {
          pdfPages = await extractPdfPages(buffer);
          extractedText = pdfPages.map((p) => p.text).join('\n\n');

          // Fallback OCR via Gemini multimodal if PDF appears scanned/image-only
          if (!extractedText.replace(/\x00/g, '').trim()) {
            try {
              const ocrText = await extractTextFromScannedPdf(buffer);
              if (ocrText.trim()) {
                extractedText = ocrText;
                pdfPages = parseOcrPageMarkers(ocrText);
              }
            } catch (ocrErr: any) {
              console.warn(
                `[ProcessingService] Scanned PDF OCR fallback failed for ${materialId}: ${
                  ocrErr?.message || ocrErr
                }`
              );
            }
          }
          break;
        }
        case 'DOCX': {
          const docxResult = await mammoth.extractRawText({ buffer });
          extractedText = docxResult.value || '';
          break;
        }
        case 'TXT': {
          extractedText = buffer.toString('utf-8');
          break;
        }
        default:
          throw new Error(`Unsupported material type for processing: ${material.type}`);
      }

      const cleanedText = extractedText.replace(/\x00/g, '').trim();

      if (!cleanedText) {
        const reason =
          material.type === 'AUDIO'
            ? 'Audio transcription yielded no audible speech'
            : 'Text extraction yielded empty content (even after scanned-PDF OCR check)';
        console.error(
          `[ProcessingService] FAILED material ${materialId} ("${material.name}"): ${reason}`
        );
        await prisma.material.update({
          where: { id: materialId },
          data: { status: 'FAILED', failureReason: reason },
        });
        return;
      }

      // 3. Split text cleanly while preserving page & heading metadata
      const chunksWithMeta = await splitWithMetadata(cleanedText, pdfPages);

      if (chunksWithMeta.length === 0) {
        await prisma.material.update({
          where: { id: materialId },
          data: { status: 'FAILED', failureReason: 'No readable chunks extracted' },
        });
        return;
      }

      // 4. Respect configured chunk cap (default 400 = ~600k chars) & record real coverage
      const maxChunks = env.MAX_CHUNKS_PER_MATERIAL;
      const targetChunks =
        chunksWithMeta.length > maxChunks
          ? chunksWithMeta.slice(0, maxChunks)
          : chunksWithMeta;

      if (chunksWithMeta.length > maxChunks) {
        console.log(
          `[ProcessingService] Document generated ${chunksWithMeta.length} chunks; indexed first ${maxChunks} (coverage tracked on Material).`
        );
      }

      const embeddings = await embedDocuments(targetChunks.map((c) => c.content));

      // 5 & 6. Atomically replace chunks using a single batched UNNEST insert
      const chunkIds: string[] = [];
      const chunkContents: string[] = [];
      const chunkIndices: number[] = [];
      const chunkMetaJson: string[] = [];
      const chunkVectors: string[] = [];
      const baseTs = Date.now();

      for (let i = 0; i < targetChunks.length; i++) {
        const entry = targetChunks[i]!;
        const embedding = embeddings[i];
        if (!entry.content || !embedding || embedding.length === 0) {
          continue;
        }
        chunkIds.push(`chk_${baseTs}_${i}_${Math.random().toString(36).substring(2, 7)}`);
        chunkContents.push(entry.content);
        chunkIndices.push(i);
        chunkMetaJson.push(JSON.stringify(entry.metadata));
        chunkVectors.push(`[${embedding.join(',')}]`);
      }

      await prisma.$transaction(async (tx) => {
        await tx.documentChunk.deleteMany({
          where: { materialId },
        });

        if (chunkIds.length > 0) {
          await tx.$executeRaw`
            INSERT INTO "DocumentChunk" ("id", "materialId", "content", "chunkIndex", "metadata", "embedding", "createdAt")
            SELECT u.id, ${materialId}, u.content, u."chunkIndex", u.meta_json::jsonb, u.vec::vector, NOW()
            FROM UNNEST(
              ${chunkIds}::text[],
              ${chunkContents}::text[],
              ${chunkIndices}::int[],
              ${chunkMetaJson}::text[],
              ${chunkVectors}::text[]
            ) AS u(id, content, "chunkIndex", meta_json, vec)
          `;
        }
      });

      // 7. Mark READY, save chunk coverage metrics & transcript fallback
      await prisma.material.update({
        where: { id: materialId },
        data: {
          status: 'READY',
          failureReason: null,
          totalChunks: chunksWithMeta.length,
          indexedChunks: chunkIds.length,
          ...(material.transcript ? {} : { transcript: cleanedText.slice(0, 250000) }),
        },
      });

      console.log(
        `[ProcessingService] Processed material ${materialId} ("${material.name}"): ${chunkIds.length}/${chunksWithMeta.length} chunks indexed.`
      );
      chatCache.clearCourse(material.courseId);
    } catch (error: any) {
      console.error(
        `[ProcessingService] FAILED material ${materialId} ("${material.name}"): ${error?.message || error}`
      );
      await prisma.material
        .update({
          where: { id: materialId },
          data: {
            status: 'FAILED',
            failureReason: error?.message || 'Processing failed',
          },
        })
        .catch(() => {});
      throw error;
    }
  }
}

export const processingService = new ProcessingService();
