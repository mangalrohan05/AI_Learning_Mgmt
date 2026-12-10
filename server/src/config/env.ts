import { z } from 'zod';
import dotenv from 'dotenv';

// Reads server/.env when the process is started
dotenv.config();

const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(8000),
  ALLOW_TEST_TOKENS: z.enum(['true', 'false']).optional(),
  // Pooled connection — used by the Express runtime
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  // Direct (non-pooled) connection — used by Prisma CLI for migrations
  DIRECT_URL: z.string().min(1, 'DIRECT_URL is required'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  CLERK_SECRET_KEY: z.string().min(1, 'CLERK_SECRET_KEY is required'),
  CLERK_WEBHOOK_SECRET: z.string().optional(),
  GUEST_TOKEN_SECRET: z.string().min(16).optional(),
  CLIENT_URL: z
    .string()
    .default('http://localhost:3000')
    .refine(
      (val) =>
        val
          .split(',')
          .map((u) => u.trim())
          .filter(Boolean)
          .every((u) => z.string().url().safeParse(u).success),
      'CLIENT_URL must be a valid URL or comma-separated list of URLs'
    ),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().default(50),
  MAX_AUDIO_FILE_SIZE_MB: z.coerce.number().default(25),
  MAX_CHUNKS_PER_MATERIAL: z.coerce.number().int().min(50).max(1000).default(400),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  GROQ_API_KEY: z.string().min(1, 'GROQ_API_KEY is required'),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error('❌  Invalid environment variables:');
  console.error(result.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = result.data;
