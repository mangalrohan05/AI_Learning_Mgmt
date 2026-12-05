import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { logger } from '../lib/logger';

// Lazy native ESM import so CommonJS server builds boot cleanly even on Node 20 without ERR_REQUIRE_ESM
const dynamicImport = Function('specifier', 'return import(specifier)') as (
  specifier: string
) => Promise<{ Webhook: new (secret: string) => { verify: (payload: string, headers: Record<string, string>) => unknown } }>;

interface ClerkWebhookEvent {
  type: string;
  data: {
    id: string;
    first_name?: string | null;
    last_name?: string | null;
    username?: string | null;
    primary_email_address_id?: string | null;
    email_addresses?: { id: string; email_address: string }[];
  };
}

export async function processClerkWebhookEvent(event: ClerkWebhookEvent) {
  const clerkId = event.data?.id;
  if (!clerkId) {
    throw new AppError(400, 'Invalid Clerk webhook payload: missing data.id');
  }

  if (event.type === 'user.created' || event.type === 'user.updated') {
    const emailObj =
      event.data.email_addresses?.find((e) => e.id === event.data.primary_email_address_id) ||
      event.data.email_addresses?.[0];
    const email = emailObj?.email_address || `${clerkId}@example.com`;
    const name =
      [event.data.first_name, event.data.last_name].filter(Boolean).join(' ') ||
      event.data.username ||
      'Student';

    const user = await prisma.user.upsert({
      where: { clerkId },
      update: { email, name },
      create: { clerkId, email, name, role: 'STUDENT' },
    });

    logger.info({ event: 'clerk_user_synced', type: event.type, clerkId }, 'Synced Clerk user');
    return { synced: true, userId: user.id };
  }

  if (event.type === 'user.deleted') {
    const res = await prisma.user.deleteMany({ where: { clerkId } });
    logger.info(
      { event: 'clerk_user_deleted', clerkId, deletedCount: res.count },
      'Processed Clerk user deletion'
    );
    return { deleted: res.count };
  }

  return { ignored: true, type: event.type };
}

const router = Router();

// Mounted BEFORE express.json() so raw payload signature verification matches Svix byte-for-byte
router.post('/clerk', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!env.CLERK_WEBHOOK_SECRET) {
      throw new AppError(503, 'Clerk webhook secret is not configured');
    }

    const svixId = req.headers['svix-id'];
    const svixTimestamp = req.headers['svix-timestamp'];
    const svixSignature = req.headers['svix-signature'];

    if (
      typeof svixId !== 'string' ||
      typeof svixTimestamp !== 'string' ||
      typeof svixSignature !== 'string'
    ) {
      throw new AppError(400, 'Missing Svix verification headers');
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body);

    const { Webhook } = await dynamicImport('svix');
    const wh = new Webhook(env.CLERK_WEBHOOK_SECRET);
    let verifiedEvent: ClerkWebhookEvent;
    try {
      const result = wh.verify(rawBody, {
        'svix-id': svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': svixSignature,
      }) as unknown;
      verifiedEvent = (
        result && typeof result === 'object' ? result : JSON.parse(rawBody)
      ) as ClerkWebhookEvent;
    } catch {
      throw new AppError(400, 'Invalid Svix webhook signature');
    }

    const result = await processClerkWebhookEvent(verifiedEvent);
    res.json({ received: true, ...result });
  } catch (error) {
    next(error);
  }
});

export default router;
