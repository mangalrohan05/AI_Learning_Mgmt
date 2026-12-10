import crypto from 'crypto';
import { env } from '../config/env';

const GUEST_TOKEN_PREFIX = 'guest.';
const DEFAULT_GUEST_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface GuestTokenPayload {
  sub: string;
  iat: number;
  exp: number;
}

function getSigningSecret(): string {
  return env.GUEST_TOKEN_SECRET || env.CLERK_SECRET_KEY;
}

function signHmac(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
}

export function isGuestTokenString(token: string): boolean {
  return token.startsWith(GUEST_TOKEN_PREFIX);
}

export function signGuestToken(
  guestClerkId: string,
  ttlSeconds = DEFAULT_GUEST_TTL_SECONDS
): { token: string; expiresAt: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: GuestTokenPayload = {
    sub: guestClerkId,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signHmac(encodedPayload);

  return {
    token: `${GUEST_TOKEN_PREFIX}${encodedPayload}.${sig}`,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

export function verifyGuestToken(token: string): GuestTokenPayload | null {
  if (!isGuestTokenString(token)) return null;
  const rest = token.slice(GUEST_TOKEN_PREFIX.length);
  const parts = rest.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = signHmac(encodedPayload);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      !parsed.sub.startsWith('guest_') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Math.floor(Date.now() / 1000) >= parsed.exp) {
      return null;
    }
    return parsed as GuestTokenPayload;
  } catch {
    return null;
  }
}
