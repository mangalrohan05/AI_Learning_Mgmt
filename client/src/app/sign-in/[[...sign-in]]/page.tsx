import { SignIn } from '@clerk/nextjs';
import { Suspense } from 'react';
import { GuestLoginButton } from '@/components/auth/guest-login-button';

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4">
      <Suspense fallback={<div className="text-muted-foreground text-sm">Loading sign in...</div>}>
        <SignIn />
      </Suspense>
      <div className="w-full max-w-[400px] space-y-2 text-center">
        <div className="relative flex items-center justify-center text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          <span className="px-3">or explore immediately</span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <GuestLoginButton
          variant="outline"
          size="default"
          label="Continue as Guest (stored in browser)"
          resumeLabel="Resume Guest Session"
          className="w-full gap-2"
        />
      </div>
    </main>
  );
}
