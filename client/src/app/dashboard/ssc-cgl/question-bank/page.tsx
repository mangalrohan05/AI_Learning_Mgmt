'use client';

import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { QuestionBankBrowser } from '@/components/ssc-cgl/QuestionBankBrowser';
import { ArrowLeft } from 'lucide-react';

export default function SscQuestionBankPage() {
  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild className="px-0 h-8 text-muted-foreground">
          <Link href="/dashboard/ssc-cgl" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" />
            Back to SSC CGL Prep Home
          </Link>
        </Button>
      </div>

      <QuestionBankBrowser />
    </div>
  );
}
