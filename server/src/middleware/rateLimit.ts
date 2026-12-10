import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request } from 'express';

function getClientKey(req: Request, prefix: string): string {
  if (req.user?.id) {
    return `${prefix}:user:${req.user.id}`;
  }
  return `${prefix}:ip:${ipKeyGenerator(req.ip || '127.0.0.1')}`;
}

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => getClientKey(req, 'api'),
  handler: (_req, res) => {
    res.status(429).json({
      error: 'Too many requests. Please slow down and try again shortly.',
    });
  },
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: (req) => (req.user?.clerkId?.startsWith('guest_') ? 10 : 25),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => getClientKey(req, 'ai'),
  handler: (_req, res) => {
    res.status(429).json({
      error: 'Too many AI requests right now. Please wait a minute and try again.',
    });
  },
});

export const guestSessionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `guest-init:${ipKeyGenerator(req.ip || '127.0.0.1')}`,
  handler: (_req, res) => {
    res.status(429).json({
      error: 'Too many guest sessions created from this IP. Please try again shortly or sign in.',
    });
  },
});

export const assistantRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `assistant:${ipKeyGenerator(req.ip || '127.0.0.1')}`,
  handler: (_req, res) => {
    res.status(429).json({
      error: 'Too many assistant questions right now. Please wait a minute and try again.',
    });
  },
});

export const nudgeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `nudge:${ipKeyGenerator(req.ip || '127.0.0.1')}`,
  handler: (_req, res) => {
    res.status(429).json({
      error: 'Companion nudge cooldown active.',
    });
  },
});
