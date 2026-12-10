'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth as useClerkAuth, useUser as useClerkUser } from '@clerk/nextjs';
import { api, GuestSessionResponse } from '@/lib/api';
import {
  clearStoredGuestSession,
  readStoredGuestSession,
  setGuestHintCookie,
  writeStoredGuestSession,
} from '@/lib/guestAuth';

export interface AppUserLike {
  id: string;
  firstName: string | null;
  fullName: string | null;
  primaryEmailAddress?: { emailAddress: string } | null;
}

interface GuestAuthContextValue {
  getToken: () => Promise<string | null>;
  isLoaded: boolean;
  isSignedIn: boolean;
  isGuest: boolean;
  isAuthenticated: boolean;
  guestLoading: boolean;
  user: AppUserLike | null | undefined;
  enterGuestMode: () => Promise<GuestSessionResponse>;
  exitGuestMode: () => void;
}

const GuestAuthContext = createContext<GuestAuthContextValue | null>(null);

export function GuestAuthProvider({ children }: { children: React.ReactNode }) {
  const { getToken: clerkGetToken, isLoaded: clerkLoaded, isSignedIn: clerkSignedIn } =
    useClerkAuth();
  const { user: clerkUser } = useClerkUser();

  const [guestSession, setGuestSession] = useState<GuestSessionResponse | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  // Restore localStorage guest session on client mount
  useEffect(() => {
    const stored = readStoredGuestSession();
    if (stored) {
      setGuestSession(stored);
      setGuestHintCookie(true);
    }
    setHydrated(true);
  }, []);

  // Clerk sign-in supersedes guest session cleanly
  useEffect(() => {
    if (clerkLoaded && clerkSignedIn) {
      clearStoredGuestSession();
      setGuestSession(null);
    }
  }, [clerkLoaded, clerkSignedIn]);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (clerkSignedIn) {
      return await clerkGetToken();
    }
    const stored = readStoredGuestSession();
    return stored?.token || null;
  }, [clerkSignedIn, clerkGetToken]);

  const enterGuestMode = useCallback(async (): Promise<GuestSessionResponse> => {
    const existing = readStoredGuestSession();
    if (existing) {
      setGuestHintCookie(true);
      setGuestSession(existing);
      return existing;
    }

    setGuestLoading(true);
    try {
      const created = await api.createGuestSession();
      writeStoredGuestSession(created);
      setGuestSession(created);
      return created;
    } finally {
      setGuestLoading(false);
    }
  }, []);

  const exitGuestMode = useCallback(() => {
    clearStoredGuestSession();
    setGuestSession(null);
  }, []);

  const isGuest = Boolean(!clerkSignedIn && guestSession);
  const isSignedIn = Boolean(clerkSignedIn);
  const isAuthenticated = isSignedIn || isGuest;

  const user = useMemo<AppUserLike | null | undefined>(() => {
    if (isSignedIn) {
      return clerkUser
        ? {
            id: clerkUser.id,
            firstName: clerkUser.firstName,
            fullName: clerkUser.fullName,
            primaryEmailAddress: clerkUser.primaryEmailAddress,
          }
        : clerkUser;
    }
    if (guestSession) {
      return {
        id: guestSession.user.id,
        firstName: 'Guest',
        fullName: guestSession.user.name,
        primaryEmailAddress: { emailAddress: guestSession.user.email },
      };
    }
    return null;
  }, [isSignedIn, clerkUser, guestSession]);

  const value = useMemo<GuestAuthContextValue>(
    () => ({
      getToken,
      isLoaded: clerkLoaded && hydrated,
      isSignedIn,
      isGuest,
      isAuthenticated,
      guestLoading,
      user,
      enterGuestMode,
      exitGuestMode,
    }),
    [
      getToken,
      clerkLoaded,
      hydrated,
      isSignedIn,
      isGuest,
      isAuthenticated,
      guestLoading,
      user,
      enterGuestMode,
      exitGuestMode,
    ]
  );

  return <GuestAuthContext.Provider value={value}>{children}</GuestAuthContext.Provider>;
}

export function useAppAuth(): GuestAuthContextValue {
  const ctx = useContext(GuestAuthContext);
  if (!ctx) {
    throw new Error('useAppAuth must be used within GuestAuthProvider');
  }
  return ctx;
}
