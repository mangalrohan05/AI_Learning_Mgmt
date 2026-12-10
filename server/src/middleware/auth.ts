import { Request, Response, NextFunction } from 'express';
import { createClerkClient, verifyToken } from '@clerk/backend';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { isGuestTokenString, verifyGuestToken } from '../lib/guestAuth';
import { AppError } from './errorHandler';

const clerkClient = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });

async function resolveUserFromToken(token: string) {
  let clerkId: string;
  let isGuest = false;
  const allowTestTokens =
    env.NODE_ENV !== 'production' && env.ALLOW_TEST_TOKENS !== 'false';

  if (allowTestTokens && token.startsWith('test_token_')) {
    clerkId = token.replace('test_token_', '');
  } else if (isGuestTokenString(token)) {
    const payload = verifyGuestToken(token);
    if (!payload) {
      throw new AppError(401, 'Unauthorized: Invalid or expired guest session');
    }
    clerkId = payload.sub;
    isGuest = true;
  } else {
    try {
      const payload = await verifyToken(token, {
        secretKey: env.CLERK_SECRET_KEY,
      });
      if (!payload.sub) {
        throw new AppError(401, 'Unauthorized: Invalid token payload');
      }
      clerkId = payload.sub;
    } catch (err: any) {
      throw new AppError(401, `Unauthorized: ${err.message || 'Token verification failed'}`);
    }
  }

  let user = await prisma.user.findUnique({
    where: { clerkId },
  });

  if (!user) {
    if (isGuest) {
      user = await prisma.user.upsert({
        where: { clerkId },
        update: {},
        create: {
          clerkId,
          email: `${clerkId}@guest.local`,
          name: 'Guest Learner',
          role: 'STUDENT',
        },
      });
    } else {
      try {
        const clerkUser = await clerkClient.users.getUser(clerkId);
        const email =
          clerkUser.emailAddresses[0]?.emailAddress ?? `${clerkId}@example.com`;
        const name =
          [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') ||
          clerkUser.username ||
          'Student';

        user = await prisma.user.upsert({
          where: { clerkId },
          update: {},
          create: {
            clerkId,
            email,
            name,
            role: 'STUDENT',
          },
        });
      } catch (userErr: any) {
        throw new AppError(500, `Failed to initialize user record: ${userErr.message}`);
      }
    }
  }

  return user;
}

export const requireAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Unauthorized: Missing or invalid authorization token');
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      throw new AppError(401, 'Unauthorized: Missing authorization token');
    }

    req.user = await resolveUserFromToken(token);
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Attaches req.user when a valid Bearer token is present, but allows unauthenticated
 * requests to proceed cleanly for shared public endpoints.
 */
export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.split(' ')[1];
  if (!token) {
    return next();
  }
  try {
    req.user = await resolveUserFromToken(token);
  } catch {
    // Non-fatal on optional routes; continue without req.user
  }
  next();
};
