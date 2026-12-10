'use client';

import * as React from 'react';
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { ClerkProvider } from '@clerk/nextjs';
import { dark } from '@clerk/themes';
import { Toaster } from '@/components/ui/sonner';
import { GuestAuthProvider } from '@/components/auth/guest-auth-provider';
import { ActiveCourseProvider } from '@/components/chat/active-course-context';
import { FloatingChatWidget } from '@/components/chat/floating-chat-widget';

function ClerkWithTheme({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === 'dark';

  return (
    <ClerkProvider
      appearance={{
        theme: isDark ? dark : undefined,
        variables: {
          colorPrimary: isDark ? '#26c485' : '#187153',
          borderRadius: '0.625rem',
        },
      }}
    >
      {children}
    </ClerkProvider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <ClerkWithTheme>
        <GuestAuthProvider>
          <ActiveCourseProvider>
            {children}
            <FloatingChatWidget />
            <Toaster position="top-right" richColors />
          </ActiveCourseProvider>
        </GuestAuthProvider>
      </ClerkWithTheme>
    </NextThemesProvider>
  );
}
