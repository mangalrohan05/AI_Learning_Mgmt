'use client';

import React from 'react';
import Link from 'next/link';
import { GateQuestionBankBrowser } from '@/components/gate/GateQuestionBankBrowser';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Database } from 'lucide-react';

export default function GateQuestionBankPage() {
  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard/gate"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to GATE CSE / DA Prep Hub
          </Link>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Database className="h-6 w-6 text-primary" />
            GATE CSE/IT &amp; GATE DA Question Bank
          </h1>
          <p className="text-sm text-muted-foreground">
            Browse verified MCQ, MSQ &amp; NAT PYQs across every CSE/IT and Data Science &amp; AI
            subject with step-by-step solutions.
          </p>
        </div>

        <Link href="/dashboard/gate">
          <Button variant="outline">Back to Exam Hub</Button>
        </Link>
      </div>

      <GateQuestionBankBrowser />
    </div>
  );
}
