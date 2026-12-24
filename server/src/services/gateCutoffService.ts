import { prisma } from '../lib/prisma';
import {
  GateStreamValue,
  INITIAL_GATE_CUTOFF_SEEDS,
} from '../lib/gateConstants';
import { logger } from '../lib/logger';

export interface GateCutoffDto {
  id: string;
  examYear: number;
  stream: GateStreamValue;
  organizingInstitute: string;
  generalCutoff: number;
  obcEwsCutoff: number;
  scStPwdCutoff: number;
  iitTargetMarks: number;
  maxMarks: number;
  sourceLabel: string;
  sourceUrl: string;
  isLatest: boolean;
  fetchedAt: Date;
}

export class GateCutoffService {
  private seeded = false;

  public async ensureSeeds(): Promise<void> {
    if (this.seeded) return;
    this.seeded = true;

    for (const seed of INITIAL_GATE_CUTOFF_SEEDS) {
      await prisma.gateCutoffBenchmark
        .upsert({
          where: {
            examYear_stream: { examYear: seed.examYear, stream: seed.stream },
          },
          update: {},
          create: { ...seed },
        })
        .catch(() => {});
    }
  }

  public async getCutoffs(): Promise<{
    latestByStream: Record<GateStreamValue, GateCutoffDto | null>;
    all: GateCutoffDto[];
  }> {
    await this.ensureSeeds();
    const rows = await prisma.gateCutoffBenchmark.findMany({
      orderBy: [{ isLatest: 'desc' }, { examYear: 'desc' }],
    });

    const all: GateCutoffDto[] = rows.map((r) => ({
      id: r.id,
      examYear: r.examYear,
      stream: r.stream as GateStreamValue,
      organizingInstitute: r.organizingInstitute,
      generalCutoff: r.generalCutoff,
      obcEwsCutoff: r.obcEwsCutoff,
      scStPwdCutoff: r.scStPwdCutoff,
      iitTargetMarks: r.iitTargetMarks,
      maxMarks: r.maxMarks,
      sourceLabel: r.sourceLabel,
      sourceUrl: r.sourceUrl,
      isLatest: r.isLatest,
      fetchedAt: r.fetchedAt,
    }));

    return {
      latestByStream: {
        CSE:
          all.find((r) => r.stream === 'CSE' && r.isLatest) ||
          all.find((r) => r.stream === 'CSE') ||
          null,
        DA:
          all.find((r) => r.stream === 'DA' && r.isLatest) ||
          all.find((r) => r.stream === 'DA') ||
          null,
      },
      all,
    };
  }

  public async refreshBenchmarks() {
    this.seeded = false;
    await this.ensureSeeds();
    await prisma.gateCutoffBenchmark
      .updateMany({ data: { fetchedAt: new Date() } })
      .catch((err) => {
        logger.warn({ err: err?.message }, 'GATE cutoff timestamp refresh skipped');
      });
    return this.getCutoffs();
  }
}

export const gateCutoffService = new GateCutoffService();
