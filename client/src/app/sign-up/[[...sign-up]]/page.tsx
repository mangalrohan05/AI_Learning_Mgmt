import { SignUp } from '@clerk/nextjs';
import { Suspense } from 'react';
import Link from 'next/link';
import { GraduationCap } from 'lucide-react';
import { GuestLoginButton } from '@/components/auth/guest-login-button';
import { AtelierBackdrop } from '@/components/layout/atelier-backdrop';

export default function SignUpPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-5 bg-background bg-dot-pattern atelier-aura p-4 overflow-hidden">
      <AtelierBackdrop variant="auth" />
      <Link
        href="/"
        className="relative z-10 inline-flex items-center gap-2.5 rounded-full border border-border/80 bg-card/90 px-4 py-2 font-bold text-base shadow-sm backdrop-blur-md"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-teal-700 text-primary-foreground shadow-sm">
          <GraduationCap className="h-4 w-4" />
        </span>
        <span>AI LMS Studio</span>
      </Link>
      <div className="relative z-10">
        <Suspense fallback={<div className="text-muted-foreground text-sm">Loading sign up...</div>}>
          <SignUp />
        </Suspense>
      </div>
      <div className="relative z-10 w-full max-w-[400px] space-y-2 text-center">
        <div className="relative flex items-center justify-center text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          <span className="px-3">or try without an account</span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <GuestLoginButton
          variant="outline"
          size="default"
          label="Continue as Guest"
          resumeLabel="Resume Guest Session"
          className="w-full gap-2 bg-card/90"
        />
      </div>
    </main>
  );
}
