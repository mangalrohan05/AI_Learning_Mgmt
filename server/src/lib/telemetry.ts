import { logger } from './logger';

export interface AiUsageMeta {
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
}

export interface AiTelemetryRecord {
  operation: string;
  model: string;
  durationMs: number;
  success: boolean;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  error?: string;
}

class AiTelemetryTracker {
  private totalCalls = 0;
  private failedCalls = 0;
  private totalInputTokens = 0;
  private totalOutputTokens = 0;
  private totalDurationMs = 0;
  private recent: AiTelemetryRecord[] = [];

  public record(input: {
    operation: string;
    model: string;
    durationMs: number;
    success: boolean;
    usage?: AiUsageMeta | null;
    error?: string;
  }) {
    const inputTokens = input.usage?.input_tokens ?? 0;
    const outputTokens = input.usage?.output_tokens ?? 0;
    const totalTokens = input.usage?.total_tokens ?? inputTokens + outputTokens;

    this.totalCalls += 1;
    if (!input.success) this.failedCalls += 1;
    this.totalInputTokens += inputTokens;
    this.totalOutputTokens += outputTokens;
    this.totalDurationMs += input.durationMs;

    const entry: AiTelemetryRecord = {
      operation: input.operation,
      model: input.model,
      durationMs: Math.round(input.durationMs),
      success: input.success,
      ...(totalTokens > 0 ? { inputTokens, outputTokens, totalTokens } : {}),
      ...(input.error ? { error: input.error } : {}),
    };

    this.recent.push(entry);
    if (this.recent.length > 50) {
      this.recent.shift();
    }

    if (input.success) {
      logger.info({ event: 'ai_call', ...entry }, `AI ${input.operation} completed`);
    } else {
      logger.warn({ event: 'ai_call_failed', ...entry }, `AI ${input.operation} failed`);
    }
  }

  public getSnapshot() {
    return {
      totalCalls: this.totalCalls,
      failedCalls: this.failedCalls,
      avgDurationMs:
        this.totalCalls > 0 ? Math.round(this.totalDurationMs / this.totalCalls) : 0,
      totalInputTokens: this.totalInputTokens,
      totalOutputTokens: this.totalOutputTokens,
      recent: this.recent.slice(-15),
    };
  }
}

export const aiTelemetry = new AiTelemetryTracker();

export function extractUsageMeta(aiMessage: any): AiUsageMeta | null {
  const meta = aiMessage?.usage_metadata;
  if (!meta || typeof meta !== 'object') return null;
  return {
    input_tokens: typeof meta.input_tokens === 'number' ? meta.input_tokens : 0,
    output_tokens: typeof meta.output_tokens === 'number' ? meta.output_tokens : 0,
    total_tokens: typeof meta.total_tokens === 'number' ? meta.total_tokens : undefined,
  };
}
