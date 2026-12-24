'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import {
  api,
  GateQuestionType,
  GateStream,
  GateTestMode,
} from '@/lib/api';
import { GatePreTestInstructions } from '@/components/gate/GatePreTestInstructions';
import { toast } from 'sonner';

export default function GateExamLaunchPage() {
  const router = useRouter();
  const { getToken } = useAppAuth();

  const [params, setParams] = useState<{
    stream: GateStream;
    mode: GateTestMode;
    targetSubject?: string;
    targetPaperCode?: string;
    questionTypeFilter?: 'ALL' | GateQuestionType;
    unseenFirst: boolean;
  }>({
    stream: 'CSE',
    mode: 'FULL_MOCK',
    unseenFirst: true,
  });

  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const streamParam = sp.get('stream') === 'DA' ? 'DA' : 'CSE';
    const rawMode = sp.get('mode');
    const modeParam: GateTestMode =
      rawMode === 'YEAR_PAPER' || rawMode === 'SUBJECT_DRILL' ? rawMode : 'FULL_MOCK';

    setParams({
      stream: streamParam,
      mode: modeParam,
      targetSubject: sp.get('subject') || undefined,
      targetPaperCode: sp.get('paperCode') || undefined,
      questionTypeFilter: (sp.get('type') as 'ALL' | GateQuestionType) || 'ALL',
      unseenFirst: sp.get('unseenFirst') !== 'false',
    });
  }, []);

  async function handleStartExam() {
    setStarting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');

      const started = await api.startGateAttempt(token, {
        stream: params.stream,
        mode: params.mode,
        targetSubject: params.targetSubject,
        targetPaperCode: params.targetPaperCode,
        questionTypeFilter: params.questionTypeFilter,
        unseenFirst: params.unseenFirst,
        resumeExisting: false,
      });

      router.replace(`/dashboard/gate/exam/${started.attempt.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not initialize GATE CBT session');
      setStarting(false);
    }
  }

  return (
    <GatePreTestInstructions
      stream={params.stream}
      mode={params.mode}
      targetSubject={params.targetSubject}
      targetPaperCode={params.targetPaperCode}
      starting={starting}
      onStartExam={handleStartExam}
    />
  );
}
