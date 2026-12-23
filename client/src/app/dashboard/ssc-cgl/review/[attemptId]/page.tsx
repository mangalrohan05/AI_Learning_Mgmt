'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import { api, SscAttemptReviewResponse } from '@/lib/api';
import { AttemptReviewView } from '@/components/ssc-cgl/AttemptReviewView';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

export default function SscAttemptReviewPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const { getToken } = useAppAuth();
  const [review, setReview] = useState<SscAttemptReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadReview() {
      try {
        const token = await getToken();
        if (!token || !attemptId) return;
        const res = await api.getSscAttemptReview(token, attemptId);
        if (active) setReview(res);
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to load exam solutions');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReview();
    return () => {
      active = false;
    };
  }, [attemptId, getToken]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground">Computing SSC Scorecard &amp; Solutions...</p>
      </div>
    );
  }

  if (error || !review) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-sm text-destructive">{error || 'Review unavailable'}</p>
        <Button asChild variant="outline">
          <Link href="/dashboard/ssc-cgl">Back to SSC CGL Prep</Link>
        </Button>
      </div>
    );
  }

  return <AttemptReviewView review={review} />;
}
