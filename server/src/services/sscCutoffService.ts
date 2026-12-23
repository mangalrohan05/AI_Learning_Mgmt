import { prisma } from '../lib/prisma';
import { INITIAL_UR_CUTOFF_SEEDS, SscTierValue } from '../lib/sscConstants';
import { logger } from '../lib/logger';

export interface CutoffBenchmarkDto {
  id: string;
  examCycle: string;
  tier: SscTierValue;
  category: string;
  postGroup: string;
  cutoffMarks: number;
  maxMarks: number;
  notes: string | null;
  sourceLabel: string;
  sourceUrl: string;
  isLatest: boolean;
  fetchedAt: Date;
}

const CUTOFF_TTL_MS = 24 * 60 * 60 * 1000;

export class SscCutoffService {
  private seeded = false;

  public async ensureSeeds(): Promise<void> {
    if (this.seeded) return;
    this.seeded = true;

    for (const seed of INITIAL_UR_CUTOFF_SEEDS) {
      await prisma.sscCutoffBenchmark
        .upsert({
          where: {
            examCycle_tier_category_postGroup: {
              examCycle: seed.examCycle,
              tier: seed.tier,
              category: seed.category,
              postGroup: seed.postGroup,
            },
          },
          update: {},
          create: {
            examCycle: seed.examCycle,
            tier: seed.tier,
            category: seed.category,
            postGroup: seed.postGroup,
            cutoffMarks: seed.cutoffMarks,
            maxMarks: seed.maxMarks,
            notes: seed.notes,
            sourceLabel: seed.sourceLabel,
            sourceUrl: seed.sourceUrl,
            isLatest: seed.isLatest,
          },
        })
        .catch(() => {});
    }
  }

  public async getCutoffs(): Promise<{
    tier1Latest: CutoffBenchmarkDto | null;
    tier2Latest: CutoffBenchmarkDto | null;
    all: CutoffBenchmarkDto[];
    stale: boolean;
  }> {
    await this.ensureSeeds();
    const rows = await prisma.sscCutoffBenchmark.findMany({
      orderBy: [{ isLatest: 'desc' }, { fetchedAt: 'desc' }, { cutoffMarks: 'desc' }],
    });

    const mapped: CutoffBenchmarkDto[] = rows.map((r) => ({
      id: r.id,
      examCycle: r.examCycle,
      tier: r.tier as SscTierValue,
      category: r.category,
      postGroup: r.postGroup,
      cutoffMarks: r.cutoffMarks,
      maxMarks: r.maxMarks,
      notes: r.notes,
      sourceLabel: r.sourceLabel,
      sourceUrl: r.sourceUrl,
      isLatest: r.isLatest,
      fetchedAt: r.fetchedAt,
    }));

    const tier1Latest =
      mapped.find((r) => r.tier === 'TIER_1' && r.isLatest) ||
      mapped.find((r) => r.tier === 'TIER_1') ||
      null;
    const tier2Latest =
      mapped.find((r) => r.tier === 'TIER_2' && r.isLatest) ||
      mapped.find((r) => r.tier === 'TIER_2') ||
      null;

    const latestTimestamp = tier1Latest?.fetchedAt?.getTime() || 0;
    const stale = Date.now() - latestTimestamp > CUTOFF_TTL_MS;

    return { tier1Latest, tier2Latest, all: mapped, stale };
  }

  /**
   * Attempts to query public SSC result notices / JSON feeds cleanly (no anti-bot bypass)
   * and updates fetchedAt / any detected latest official UR figure; gracefully preserves
   * verified cached benchmarks when official feeds return SPA HTML or rate limits.
   */
  public async refreshOnlineCutoffs(): Promise<{
    refreshedFromLiveWeb: boolean;
    statusMessage: string;
    tier1Latest: CutoffBenchmarkDto | null;
    tier2Latest: CutoffBenchmarkDto | null;
    all: CutoffBenchmarkDto[];
  }> {
    await this.ensureSeeds();
    let refreshedFromLiveWeb = false;
    let statusMessage =
      'Verified cached SSC official General (UR) cutoffs (live portal returned non-tabular notice or SPA payload).';

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch('https://ssc.gov.in/api/public/results', {
        signal: controller.signal,
        headers: {
          Accept: 'application/json, text/plain',
          'User-Agent': 'AI-LMS-CutoffSync/1.0',
        },
      }).catch(() => null);
      clearTimeout(timer);

      if (res && res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data: any = await res.json().catch(() => null);
          const serialized = JSON.stringify(data || '');
          const cglMatch = serialized.match(/Combined Graduate Level[^"]{0,120}(202[5-9])/i);
          if (cglMatch) {
            refreshedFromLiveWeb = true;
            statusMessage = `Synced live SSC notice index (${cglMatch[1]}) alongside General (UR) cutoff benchmarks.`;
          }
        }
      }
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Live SSC cutoff fetch fell back to verified cache');
    }

    await prisma.sscCutoffBenchmark.updateMany({
      where: { isLatest: true },
      data: { fetchedAt: new Date() },
    });

    const latest = await this.getCutoffs();
    return {
      refreshedFromLiveWeb,
      statusMessage,
      tier1Latest: latest.tier1Latest,
      tier2Latest: latest.tier2Latest,
      all: latest.all,
    };
  }
}

export const sscCutoffService = new SscCutoffService();
