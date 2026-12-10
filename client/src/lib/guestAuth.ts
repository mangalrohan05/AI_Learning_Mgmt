import type { GuestSessionResponse } from '@/lib/api';

export const GUEST_STORAGE_KEY = 'ai_lms_guest_session';
export const GUEST_COOKIE_NAME = 'ai_lms_guest';

export function setGuestHintCookie(active: boolean) {
  if (typeof document === 'undefined') return;
  if (active) {
    document.cookie = `${GUEST_COOKIE_NAME}=1; path=/; max-age=604800; SameSite=Lax`;
  } else {
    document.cookie = `${GUEST_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  }
}

export function clearStoredGuestSession() {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(GUEST_STORAGE_KEY);
    } catch {
      // ignore storage restrictions
    }
  }
  setGuestHintCookie(false);
}

export function readStoredGuestSession(): GuestSessionResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<GuestSessionResponse>;
    if (
      !parsed ||
      typeof parsed.token !== 'string' ||
      !parsed.token.startsWith('guest.') ||
      typeof parsed.expiresAt !== 'string' ||
      !parsed.user?.id
    ) {
      clearStoredGuestSession();
      return null;
    }

    const expMs = Date.parse(parsed.expiresAt);
    if (!Number.isFinite(expMs) || expMs <= Date.now() + 60_000) {
      clearStoredGuestSession();
      return null;
    }

    return parsed as GuestSessionResponse;
  } catch {
    clearStoredGuestSession();
    return null;
  }
}

export function writeStoredGuestSession(session: GuestSessionResponse) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(session));
  }
  setGuestHintCookie(true);
}
