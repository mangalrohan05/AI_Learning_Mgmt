'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, SscEnglishFocus, SscSection, SscTestMode, SscTier } from '@/lib/api';
import { PreTestInstructions } from '@/components/ssc-cgl/PreTestInstructions';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

function LaunchInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { getToken, user } = useAppAuth();
  const [starting, setStarting] = useState(false);

  const tier = (params.get('tier') === 'TIER_2' ? 'TIER_2' : 'TIER_1') as SscTier;
  const modeParam = params.get('mode');
  const mode = (
    modeParam === 'SECTIONAL' || modeParam === 'DEST_TYPING' ? modeParam : 'RANDOM_FULL'
  ) as SscTestMode;
  const sectionParam = params.get('section') as SscSection | null;
  const focusParam = params.get('englishFocus');
  const englishFocus = (
    focusParam === 'STANDALONE_ONLY' || focusParam === 'PASSAGE_ONLY'
      ? focusParam
      : undefined
  ) as SscEnglishFocus | undefined;
  const unseenFirst = params.get('unseenFirst') !== '0';

  const candidateName = user?.firstName || user?.fullName || 'Candidate';

  async function handleStart() {
    setStarting(true);
    try {
      // Request Fullscreen cleanly inside click user-gesture before navigation
      const docEl = document.documentElement as any;
      if (!document.fullscreenElement && docEl?.requestFullscreen) {
        await docEl.requestFullscreen().catch(() => {});
      }

      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const started = await api.startSscAttempt(token, {
        tier,
        mode,
        targetSection: sectionParam || undefined,
        englishFocus,
        unseenFirst,
        resumeExisting: false,
      });

      router.replace(`/dashboard/ssc-cgl/exam/${started.attempt.id}`);
    } catch (err: any) {
      setStarting(false);
      toast.error(err?.message || 'Could not start SSC mock test');
    }
  }

  return (
    <PreTestInstructions
      tier={tier}
      mode={mode}
      targetSection={sectionParam || undefined}
      englishFocus={englishFocus}
      candidateName={candidateName}
      starting={starting}
      onCancel={() => router.push('/dashboard/ssc-cgl')}
      onConfirmStart={handleStart}
    />
  );
}

export default function SscExamLaunchPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 flex items-center justify-center bg-[#f4f6fa]">
          <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
        </div>
      }
    >
      <LaunchInner />
    </Suspense>
  );
}
