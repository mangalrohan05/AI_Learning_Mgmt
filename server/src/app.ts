import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { apiRateLimiter } from './middleware/rateLimit';
import { requireAuth } from './middleware/auth';
import { requestLogger } from './middleware/requestLogger';
import { aiTelemetry } from './lib/telemetry';
import { openApiSpec, renderDocsHtml } from './docs/openapi';
import webhookRoutes from './routes/webhooks';
import authRoutes from './routes/auth';
import courseRoutes from './routes/courses';
import materialRoutes from './routes/materials';
import quizRoutes from './routes/quizzes';
import progressRoutes from './routes/progress';
import curriculumRoutes from './routes/curriculum';
import assistantRoutes from './routes/assistant';
import sscRoutes from './routes/ssc';
import gateRoutes from './routes/gate';
import { errorHandler } from './middleware/errorHandler';

const app = express();

// Trust the first reverse proxy (Render / Vercel edge) for accurate IP rate-limiting
app.set('trust proxy', 1);

// ── Security Headers ──────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// ── CORS ──────────────────────────────────────────────────────
const configuredOrigins = env.CLIENT_URL.split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const STATIC_VERCEL_ORIGINS = new Set<string>([
  'https://momome.vercel.app',
  'https://ddooble.vercel.app',
  'https://ai-learning-mgmt.vercel.app',
  ...configuredOrigins,
]);

const PROJECT_VERCEL_PREVIEW_PATTERNS: RegExp[] = [
  /^https:\/\/ai-learning-mgmt(?:-[a-z0-9-]+)?\.vercel\.app$/i,
  /^https:\/\/[a-z0-9-]+-rohans-projects-3dc4d017\.vercel\.app$/i,
];

export function isOriginAllowed(origin: string): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (STATIC_VERCEL_ORIGINS.has(normalized)) return true;
  return PROJECT_VERCEL_PREVIEW_PATTERNS.some((re) => re.test(normalized));
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    optionsSuccessStatus: 204,
  })
);

// ── Webhooks (raw body required BEFORE express.json() for Svix) ──
app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRoutes);

// ── Body parsers ──────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Request ID & Structured HTTP Logging ──────────────────────
app.use(requestLogger);

// ── OpenAPI Documentation ─────────────────────────────────────
app.get('/api/docs.json', (_req, res) => {
  res.json(openApiSpec);
});
app.get('/api/docs', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderDocsHtml());
});

// ── Health Check ──────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// ── API Routes ────────────────────────────────────────────────
app.use('/api', apiRateLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/curriculum', curriculumRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/ssc', sscRoutes);
app.use('/api/gate', gateRoutes);

// ── Observability Telemetry Snapshot (authenticated) ──────────
app.get('/api/metrics/ai', requireAuth, (_req, res) => {
  res.json(aiTelemetry.getSnapshot());
});

// ── Central Error Handler ─────────────────────────────────────
app.use(errorHandler);

export { app };
