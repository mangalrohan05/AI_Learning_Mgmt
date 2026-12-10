'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { Loader2, UserCheck } from 'lucide-react';
import { toast } from 'sonner';

interface GuestLoginButtonProps {
  label?: string;
  resumeLabel?: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
}

export function GuestLoginButton({
  label = 'Continue as Guest',
  resumeLabel = 'Resume Guest Session',
  variant = 'secondary',
  size = 'lg',
  className,
}: GuestLoginButtonProps) {
  const router = useRouter();
  const { isGuest, enterGuestMode, guestLoading } = useAppAuth();
  const [navigating, setNavigating] = useState(false);

  const busy = guestLoading || navigating;

  async function handleGuestLogin() {
    setNavigating(true);
    try {
      await enterGuestMode();
      toast.success('Signed in as Guest (saved in localStorage)');
      router.push('/dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to start guest session';
      toast.error(msg);
      setNavigating(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={busy}
      onClick={handleGuestLogin}
      className={className}
    >
      {busy ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Starting Guest...</span>
        </>
      ) : (
        <>
          <UserCheck className="h-4 w-4" />
          <span>{isGuest ? resumeLabel : label}</span>
        </>
      )}
    </Button>
  );
}
