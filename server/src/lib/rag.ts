import { prisma } from './prisma';
import { embedQuery } from './ai';

export interface RetrieveChunksOptions {
  courseId: string;
  materialId?: string;
  queryText: string;
  limit?: number;
  expandNeighbors?: boolean;
  minVectorSimilarity?: number;
}

export interface RetrievedChunk {
  id: string;
  materialId: string;
  materialName: string;
  chunkIndex: number;
  content: string;
  metadata: Record<string, unknown> | null;
  similarity: number;
  ftsScore: number;
  rrfScore: number;
}

interface RawHybridRow {
  id: string;
  materialId: string;
  materialName: string;
  chunkIndex: number;
  content: string;
  metadata: unknown;
  similarity: number;
  ftsScore: number;
  rrfScore: number;
}

interface RawNeighborRow {
  id: string;
  materialId: string;
  chunkIndex: number;
  content: string;
}

export function formatMaterialSourceName(
  materialName: string,
  metadata?: Record<string, unknown> | null
): string {
  if (!metadata) return materialName;
  const pageStart = typeof metadata.pageStart === 'number' ? metadata.pageStart : metadata.page;
  const pageEnd = typeof metadata.pageEnd === 'number' ? metadata.pageEnd : pageStart;
  if (typeof pageStart === 'number') {
    if (typeof pageEnd === 'number' && pageEnd > pageStart) {
      return `${materialName} (pp. ${pageStart}-${pageEnd})`;
    }
    return `${materialName} (p. ${pageStart})`;
  }
  if (typeof metadata.heading === 'string' && metadata.heading.trim()) {
    return `${materialName} — ${metadata.heading.trim()}`;
  }
  return materialName;
}

/**
 * Shared Hybrid RAG retrieval engine across Chat, Curriculum Teaching, and Assignments:
 * Combines pgvector cosine similarity + PostgreSQL stored tsvector full-text search
 * via Reciprocal Rank Fusion (RRF), filters out low-relevance noise, and optionally
 * expands top hits with adjacent chunks (chunkIndex ± 1) for uninterrupted context.
 */
export async function retrieveCourseChunks(
  options: RetrieveChunksOptions
): Promise<RetrievedChunk[]> {
  const {
    courseId,
    materialId,
    queryText,
    limit = 5,
    expandNeighbors = true,
    minVectorSimilarity = 0.22,
  } = options;

  const readyCount = await prisma.material.count({
    where: {
      courseId,
      status: 'READY',
      ...(materialId ? { id: materialId } : {}),
    },
  });
  if (readyCount === 0) return [];

  const cleanQuery = queryText.trim();
  if (!cleanQuery) return [];

  const queryVector = await embedQuery(cleanQuery);
  const vectorString = `[${queryVector.join(',')}]`;

  const rows = materialId
    ? await prisma.$queryRaw<RawHybridRow[]>`
        WITH vector_hits AS (
          SELECT
            dc.id,
            ROW_NUMBER() OVER (ORDER BY dc.embedding <=> ${vectorString}::vector ASC) AS v_rank,
            (1 - (dc.embedding <=> ${vectorString}::vector))::float AS similarity
          FROM "DocumentChunk" dc
          JOIN "Material" m ON m.id = dc."materialId"
          WHERE dc."materialId" = ${materialId}
            AND m.status = 'READY'
            AND dc.embedding IS NOT NULL
          ORDER BY dc.embedding <=> ${vectorString}::vector ASC
          LIMIT 18
        ),
        fts_hits AS (
          SELECT
            dc.id,
            ROW_NUMBER() OVER (ORDER BY ts_rank_cd(dc."searchVector", q.tsq) DESC) AS f_rank,
            ts_rank_cd(dc."searchVector", q.tsq)::float AS fts_score
          FROM "DocumentChunk" dc
          JOIN "Material" m ON m.id = dc."materialId"
          CROSS JOIN (
            SELECT COALESCE(NULLIF(websearch_to_tsquery('english', ${cleanQuery}), ''), plainto_tsquery('english', ${cleanQuery})) AS tsq
          ) q
          WHERE dc."materialId" = ${materialId}
            AND m.status = 'READY'
            AND dc."searchVector" IS NOT NULL
            AND dc."searchVector" @@ q.tsq
          ORDER BY fts_score DESC
          LIMIT 18
        ),
        combined AS (
          SELECT
            COALESCE(v.id, f.id) AS id,
            COALESCE(v.similarity, 0)::float AS similarity,
            COALESCE(f.fts_score, 0)::float AS "ftsScore",
            (COALESCE(1.0 / (60 + v.v_rank), 0) + COALESCE(1.0 / (60 + f.f_rank), 0))::float AS "rrfScore"
          FROM vector_hits v
          FULL OUTER JOIN fts_hits f ON f.id = v.id
        )
        SELECT
          dc.id,
          dc."materialId",
          m.name AS "materialName",
          dc."chunkIndex",
          dc.content,
          dc.metadata,
          c.similarity,
          c."ftsScore",
          c."rrfScore"
        FROM combined c
        JOIN "DocumentChunk" dc ON dc.id = c.id
        JOIN "Material" m ON m.id = dc."materialId"
        WHERE c."ftsScore" > 0 OR c.similarity >= ${minVectorSimilarity}
        ORDER BY c."rrfScore" DESC, c.similarity DESC
        LIMIT ${limit}`
    : await prisma.$queryRaw<RawHybridRow[]>`
        WITH vector_hits AS (
          SELECT
            dc.id,
            ROW_NUMBER() OVER (ORDER BY dc.embedding <=> ${vectorString}::vector ASC) AS v_rank,
            (1 - (dc.embedding <=> ${vectorString}::vector))::float AS similarity
          FROM "DocumentChunk" dc
          JOIN "Material" m ON m.id = dc."materialId"
          WHERE m."courseId" = ${courseId}
            AND m.status = 'READY'
            AND dc.embedding IS NOT NULL
          ORDER BY dc.embedding <=> ${vectorString}::vector ASC
          LIMIT 18
        ),
        fts_hits AS (
          SELECT
            dc.id,
            ROW_NUMBER() OVER (ORDER BY ts_rank_cd(dc."searchVector", q.tsq) DESC) AS f_rank,
            ts_rank_cd(dc."searchVector", q.tsq)::float AS fts_score
          FROM "DocumentChunk" dc
          JOIN "Material" m ON m.id = dc."materialId"
          CROSS JOIN (
            SELECT COALESCE(NULLIF(websearch_to_tsquery('english', ${cleanQuery}), ''), plainto_tsquery('english', ${cleanQuery})) AS tsq
          ) q
          WHERE m."courseId" = ${courseId}
            AND m.status = 'READY'
            AND dc."searchVector" IS NOT NULL
            AND dc."searchVector" @@ q.tsq
          ORDER BY fts_score DESC
          LIMIT 18
        ),
        combined AS (
          SELECT
            COALESCE(v.id, f.id) AS id,
            COALESCE(v.similarity, 0)::float AS similarity,
            COALESCE(f.fts_score, 0)::float AS "ftsScore",
            (COALESCE(1.0 / (60 + v.v_rank), 0) + COALESCE(1.0 / (60 + f.f_rank), 0))::float AS "rrfScore"
          FROM vector_hits v
          FULL OUTER JOIN fts_hits f ON f.id = v.id
        )
        SELECT
          dc.id,
          dc."materialId",
          m.name AS "materialName",
          dc."chunkIndex",
          dc.content,
          dc.metadata,
          c.similarity,
          c."ftsScore",
          c."rrfScore"
        FROM combined c
        JOIN "DocumentChunk" dc ON dc.id = c.id
        JOIN "Material" m ON m.id = dc."materialId"
        WHERE c."ftsScore" > 0 OR c.similarity >= ${minVectorSimilarity}
        ORDER BY c."rrfScore" DESC, c.similarity DESC
        LIMIT ${limit}`;

  if (rows.length === 0) return [];

  const results: RetrievedChunk[] = rows.map((r) => ({
    id: r.id,
    materialId: r.materialId,
    materialName: r.materialName,
    chunkIndex: r.chunkIndex,
    content: r.content,
    metadata:
      r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata)
        ? (r.metadata as Record<string, unknown>)
        : null,
    similarity: Number(r.similarity ?? 0),
    ftsScore: Number(r.ftsScore ?? 0),
    rrfScore: Number(r.rrfScore ?? 0),
  }));

  // Neighbor-chunk window expansion for top 2 hits when they might straddle a boundary
  if (expandNeighbors) {
    const seenChunkKeys = new Set(
      results.map((r) => `${r.materialId}:${r.chunkIndex}`)
    );

    const targets = results.slice(0, 2);
    const neighborPairs: { materialId: string; chunkIndex: number }[] = [];
    for (const t of targets) {
      for (const adj of [t.chunkIndex - 1, t.chunkIndex + 1]) {
        if (adj >= 0 && !seenChunkKeys.has(`${t.materialId}:${adj}`)) {
          neighborPairs.push({ materialId: t.materialId, chunkIndex: adj });
        }
      }
    }

    if (neighborPairs.length > 0) {
      const neighbors = await prisma.documentChunk.findMany({
        where: {
          OR: neighborPairs.map((p) => ({
            materialId: p.materialId,
            chunkIndex: p.chunkIndex,
          })),
        },
        select: { id: true, materialId: true, chunkIndex: true, content: true },
      });

      const neighborMap = new Map<string, RawNeighborRow>();
      for (const n of neighbors) {
        neighborMap.set(`${n.materialId}:${n.chunkIndex}`, n);
      }

      for (const t of targets) {
        const prev = neighborMap.get(`${t.materialId}:${t.chunkIndex - 1}`);
        const next = neighborMap.get(`${t.materialId}:${t.chunkIndex + 1}`);
        const pieces: string[] = [];
        if (prev?.content) pieces.push(prev.content.slice(-350).trim());
        pieces.push(t.content.trim());
        if (next?.content) pieces.push(next.content.slice(0, 350).trim());
        t.content = pieces.join('\n...\n');
      }
    }
  }

  return results;
}
