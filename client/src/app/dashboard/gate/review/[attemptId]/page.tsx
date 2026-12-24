'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, GateAttemptReviewResponse } from '@/lib/api';
import { GateReviewView } from '@/components/gate/GateReviewView';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle } from 'lucide-react';

export default function GateAttemptReviewPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const { getToken } = useAppAuth();

  const [review, setReview] = useState<GateAttemptReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = await getToken();
        if (!token || !attemptId) return;
        const res = await api.getGateAttemptReview(token, attemptId);
        if (active) setReview(res);
      } catch (err: any) {
        if (active) setErrorMsg(err?.message || 'Unable to load GATE review report');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [attemptId, getToken]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (errorMsg || !review) {
    return (
      <Card className="p-8 text-center space-y-4">
        <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
        <h2 className="text-lg font-semibold">Review Unavailable</h2>
        <p className="text-sm text-muted-foreground">{errorMsg || 'Attempt not found'}</p>
        <Link href="/dashboard/gate">
          <Button>Return to GATE Hub</Button>
        </Link>
      </Card>
    );
  }

  return <GateReviewView review={review} />;
}
