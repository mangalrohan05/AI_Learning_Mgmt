'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, SscActiveExamPayload, SscAttemptReviewResponse } from '@/lib/api';
import { TcsIonExamInterface } from '@/components/ssc-cgl/TcsIonExamInterface';
import { DestTypingInterface } from '@/components/ssc-cgl/DestTypingInterface';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function SscActiveExamPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { getToken, user } = useAppAuth();

  const [payload, setPayload] = useState<SscActiveExamPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadAttempt() {
      try {
        const token = await getToken();
        if (!token || !attemptId) return;

        const res = await api.getSscAttempt(token, attemptId);
        if (!active) return;

        if ('expiredAndSubmitted' in res && res.expiredAndSubmitted) {
          router.replace(`/dashboard/ssc-cgl/review/${attemptId}`);
          return;
        }

        setPayload(res as SscActiveExamPayload);
      } catch (err: any) {
        if (!active) return;
        toast.error(err?.message || 'Unable to load exam session');
        router.replace('/dashboard/ssc-cgl');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAttempt();
    return () => {
      active = false;
    };
  }, [attemptId, getToken, router]);

  function handleFinished(_review: SscAttemptReviewResponse) {
    router.replace(`/dashboard/ssc-cgl/review/${attemptId}`);
  }

  if (loading || !payload) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f4f6fa] text-slate-900 gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-blue-700" />
        <p className="text-sm font-medium">Loading SSC CGL CBT Terminal...</p>
      </div>
    );
  }

  const candidateName = user?.firstName || user?.fullName || 'Candidate';

  if (payload.attempt.mode === 'DEST_TYPING') {
    return (
      <DestTypingInterface
        initialData={payload}
        candidateName={candidateName}
        getToken={getToken}
        onFinished={handleFinished}
      />
    );
  }

  return (
    <TcsIonExamInterface
      initialData={payload}
      candidateName={candidateName}
      getToken={getToken}
      onFinished={handleFinished}
    />
  );
}
