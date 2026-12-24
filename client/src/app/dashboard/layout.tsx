'use client';

import { UserButton } from '@clerk/nextjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/sidebar';
import { useEffect, useState } from 'react';
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme-toggle';
import { BackendWakeBanner } from '@/components/layout/backend-wake-banner';
import { AtelierBackdrop } from '@/components/layout/atelier-backdrop';
import { useAppAuth } from '@/components/auth/guest-auth-provider';

const SIDEBAR_STORAGE_KEY = 'ai_lms_sidebar_collapsed';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { isLoaded, isSignedIn, isGuest, exitGuestMode } = useAppAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Hydrate desktop sidebar collapsed state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1') {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage failure
      }
      return next;
    });
  }

  // Enforce either Clerk sign-in or valid localStorage Guest session
  useEffect(() => {
    if (isLoaded && !isSignedIn && !isGuest) {
      exitGuestMode();
      router.replace('/sign-in');
    }
  }, [isLoaded, isSignedIn, isGuest, exitGuestMode, router]);

  function handleExitGuest() {
    exitGuestMode();
    router.push('/');
  }

  return (
    <div className="flex h-screen h-dvh overflow-hidden bg-background text-foreground">
      {/* Desktop Sidebar (fixed height, stays pinned while main content scrolls) */}
      <div className="hidden md:flex md:h-full md:shrink-0">
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapse}
          className="h-full"
        />
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative flex w-64 h-full flex-col bg-card z-50 border-r border-border overflow-y-auto">
            <div className="flex justify-end p-2 shrink-0">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <Sidebar className="border-r-0 flex-1" />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card/85 px-6 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={toggleSidebarCollapse}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>
            <span className="font-medium text-sm text-muted-foreground hidden sm:inline-block">
              Workspace
            </span>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            {isSignedIn ? (
              <UserButton />
            ) : isGuest ? (
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-xs font-medium">
                  Guest
                </Badge>
                <Button variant="outline" size="sm" className="h-8 text-xs" asChild>
                  <Link href="/sign-in">Sign in</Link>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 text-xs text-muted-foreground"
                  onClick={handleExitGuest}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Exit</span>
                </Button>
              </div>
            ) : null}
          </div>
        </header>

        {/* Guest session indicator bar */}
        {isGuest && (
          <div className="border-b border-border bg-accent/50 px-6 py-2 text-xs text-accent-foreground flex flex-wrap items-center justify-between gap-2">
            <span>
              Browsing as a guest — your courses and notes are saved in this browser.
            </span>
            <Link href="/sign-up" className="font-medium underline underline-offset-4">
              Create free account
            </Link>
          </div>
        )}

        {/* Global Cold-Start Wake Notice */}
        <BackendWakeBanner />

        {/* Page Content with Layered Backdrop Illustration & Dot Stationery Surface */}
        <main className="relative flex-1 overflow-y-auto p-6 md:p-8 bg-dot-pattern atelier-aura">
          <AtelierBackdrop variant="workspace" className="opacity-95" />
          <div className="relative z-10">{children}</div>
        </main>
      </div>
    </div>
  );
}
