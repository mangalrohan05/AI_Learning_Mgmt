'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import {
  api,
  GateActiveExamPayload,
  GateAttemptReviewResponse,
} from '@/lib/api';
import { GateExamInterface } from '@/components/gate/GateExamInterface';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function GateActiveExamPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { getToken, user } = useAppAuth();

  const [payload, setPayload] = useState<GateActiveExamPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = await getToken();
        if (!token || !attemptId) return;

        const res = await api.getGateAttempt(token, attemptId);
        if (!active) return;

        if (res.attempt.status !== 'IN_PROGRESS') {
          router.replace(`/dashboard/gate/review/${attemptId}`);
          return;
        }
        setPayload(res as GateActiveExamPayload);
      } catch (err: any) {
        if (!active) return;
        toast.error(err?.message || 'Unable to load GATE exam session');
        router.replace('/dashboard/gate');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [attemptId, getToken, router]);

  function handleFinished(_review: GateAttemptReviewResponse) {
    router.replace(`/dashboard/gate/review/${attemptId}`);
  }

  if (loading || !payload) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f4f6fa] text-slate-900 gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-[#1f3b5c]" />
        <p className="text-sm font-medium">Loading GATE TCS iON CBT Terminal...</p>
      </div>
    );
  }

  const candidateName = user?.firstName || user?.fullName || 'GATE Candidate';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#eef2f6]">
      <GateExamInterface
        initialData={payload}
        candidateName={candidateName}
        getToken={getToken}
        onFinished={handleFinished}
      />
    </div>
  );
}
