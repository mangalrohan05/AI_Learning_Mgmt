'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import {
  api,
  Course,
  SscExportFormat,
  SscShareMaterialResponse,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  Share2,
} from 'lucide-react';
import { toast } from 'sonner';

interface SscAssessmentActionsProps {
  attemptId: string;
  attemptTitle: string;
  compact?: boolean;
  examDomain?: 'ssc' | 'gate';
}

const EXPORT_FORMATS: {
  key: SscExportFormat;
  label: string;
  ext: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'md', label: 'Markdown Study Sheet', ext: '.md', icon: FileText },
  { key: 'txt', label: 'Plain Text Paper & Key', ext: '.txt', icon: FileText },
  { key: 'csv', label: 'Excel / CSV Breakdown', ext: '.csv', icon: FileSpreadsheet },
  { key: 'html', label: 'Offline Web / Printable HTML', ext: '.html', icon: FileCode2 },
  { key: 'json', label: 'Structured JSON Archive', ext: '.json', icon: FileCode2 },
];

export function SscAssessmentActions({
  attemptId,
  attemptTitle,
  compact = false,
  examDomain = 'ssc',
}: SscAssessmentActionsProps) {
  const { getToken } = useAppAuth();
  const isGate = examDomain === 'gate';
  const defaultCourseName = isGate
    ? 'GATE PYQ Study Material'
    : 'SSC CGL PYQ Study Material';

  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);

  const [targetMode, setTargetMode] = useState<'new' | 'existing'>('new');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState(defaultCourseName);
  const [scope, setScope] = useState<'WRONG_AND_SKIPPED' | 'ALL'>('WRONG_AND_SKIPPED');
  const [materialTitle, setMaterialTitle] = useState(`${attemptTitle} — Review Notes`);

  const [sharing, setSharing] = useState(false);
  const [sharedResult, setSharedResult] = useState<SscShareMaterialResponse | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Sync title when prop changes
  useEffect(() => {
    setMaterialTitle(`${attemptTitle} — Review Notes`);
  }, [attemptTitle]);

  async function loadWritableCourses() {
    setLoadingCourses(true);
    try {
      const token = await getToken();
      if (!token) return;
      const page = await api.getCoursesPage(token, { limit: 50 });
      const writable = page.items.filter(
        (c) => (c.isOwner ?? true) || c.uploadPolicy !== 'OWNER_ONLY'
      );
      setCourses(writable);
      if (writable.length > 0 && !selectedCourseId) {
        const keyword = isGate ? 'gate' : 'ssc';
        const matchingCourse = writable.find((c) =>
          c.title.toLowerCase().includes(keyword)
        );
        if (matchingCourse) {
          setSelectedCourseId(matchingCourse.id);
          setTargetMode('existing');
        } else {
          setSelectedCourseId(writable[0]!.id);
        }
      }
    } catch {
      // Non-blocking; new-course creation still works seamlessly
    } finally {
      setLoadingCourses(false);
    }
  }

  function handleOpenShareDialog() {
    setSharedResult(null);
    setShareOpen(true);
    loadWritableCourses();
  }

  async function handleDownload(format: SscExportFormat) {
    setDownloadingFormat(format);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session required');
      const { blob, fileName } = isGate
        ? await api.exportGateAttemptDownload(token, attemptId, format)
        : await api.exportSscAttemptDownload(token, attemptId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloadMenuOpen(false);
      setDownloadModalOpen(false);
      toast.success(`Downloaded ${fileName}`);
    } catch (err: any) {
      toast.error(err?.message || 'Download failed');
    } finally {
      setDownloadingFormat(null);
    }
  }

  async function handlePrintPdf() {
    setDownloadingFormat('pdf');
    try {
      const token = await getToken();
      if (!token) throw new Error('Session required');
      const { blob } = isGate
        ? await api.exportGateAttemptDownload(token, attemptId, 'html')
        : await api.exportSscAttemptDownload(token, attemptId, 'html');
      const htmlText = await blob.text();
      const printWin = window.open('', '_blank', 'width=960,height=780');
      if (!printWin) {
        toast.error('Pop-up blocked. Allow pop-ups or download HTML/Markdown instead.');
        return;
      }
      printWin.document.open();
      printWin.document.write(htmlText);
      printWin.document.close();
      printWin.focus();
      window.setTimeout(() => {
        printWin.print();
      }, 300);
      setDownloadMenuOpen(false);
      setDownloadModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Could not prepare printable PDF view');
    } finally {
      setDownloadingFormat(null);
    }
  }

  async function handleCopyReviewLink() {
    try {
      const reviewPath = isGate ? `/dashboard/gate/review/${attemptId}` : `/dashboard/ssc-cgl/review/${attemptId}`;
      const link = `${window.location.origin}${reviewPath}`;
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      toast.success('Attempt review link copied');
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      toast.error('Could not copy link');
    }
  }

  async function handleShareSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSharing(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session required');

      const sharePayload = {
        ...(targetMode === 'existing' && selectedCourseId
          ? { courseId: selectedCourseId }
          : { createCourseTitle: newCourseTitle.trim() || defaultCourseName }),
        scope,
        title: materialTitle.trim() || undefined,
      };
      const res = isGate
        ? await api.shareGateAttemptToMaterial(token, attemptId, sharePayload)
        : await api.shareSscAttemptToMaterial(token, attemptId, sharePayload);

      setSharedResult(res);
      toast.success(`Saved to "${res.courseTitle}" Study Materials`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to share assessment to AI LMS Study Materials');
    } finally {
      setSharing(false);
    }
  }

  const renderDownloadOptions = () => (
    <div className="text-xs space-y-1">
      <button
        type="button"
        onClick={handlePrintPdf}
        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-muted transition-colors font-medium text-foreground"
      >
        <span className="inline-flex items-center gap-2">
          <Printer className="h-3.5 w-3.5 text-primary" />
          Print / Save as PDF
        </span>
        <span className="text-[10px] font-mono text-muted-foreground">.pdf</span>
      </button>

      <div className="my-1 border-t border-border/70" />

      {EXPORT_FORMATS.map((fmt) => {
        const Icon = fmt.icon;
        return (
          <button
            key={fmt.key}
            type="button"
            onClick={() => handleDownload(fmt.key)}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-muted transition-colors text-foreground"
          >
            <span className="inline-flex items-center gap-2">
              <Icon className="h-3.5 w-3.5 text-muted-foreground" />
              {fmt.label}
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">{fmt.ext}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="relative inline-flex flex-wrap items-center gap-1.5">
      {/* Download Format Menu Trigger */}
      <div className="relative">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            compact ? setDownloadModalOpen(true) : setDownloadMenuOpen((v) => !v)
          }
          disabled={Boolean(downloadingFormat)}
          className={compact ? 'h-7 px-2.5 text-xs gap-1' : 'h-8 px-3 text-xs gap-1.5'}
          title="Download assessment in PDF, Markdown, TXT, CSV, HTML, or JSON"
        >
          {downloadingFormat ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          <span>{compact ? 'Download' : 'Download Assessment'}</span>
        </Button>

        {downloadMenuOpen && !compact && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setDownloadMenuOpen(false)}
            />
            <div className="absolute right-0 mt-1.5 z-50 w-64 rounded-xl border border-border bg-card p-1.5 shadow-xl">
              {renderDownloadOptions()}
            </div>
          </>
        )}
      </div>

      {/* Table-safe Download Format Dialog when triggered in compact mode */}
      <Dialog open={downloadModalOpen} onOpenChange={setDownloadModalOpen}>
        <DialogContent className="sm:max-w-[360px]">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Download className="h-4 w-4 text-primary" />
              Download PYQ Assessment
            </DialogTitle>
            <DialogDescription className="text-xs line-clamp-1">
              {attemptTitle}
            </DialogDescription>
          </DialogHeader>
          {renderDownloadOptions()}
        </DialogContent>
      </Dialog>

      {/* Direct Send / Link to AI LMS Study Material */}
      <Button
        type="button"
        variant={compact ? 'secondary' : 'default'}
        size="sm"
        onClick={handleOpenShareDialog}
        className={compact ? 'h-7 px-2.5 text-xs gap-1' : 'h-8 px-3 text-xs gap-1.5'}
        title="Save this PYQ assessment directly into an AI LMS course as indexed Study Material"
      >
        <Share2 className="h-3.5 w-3.5" />
        <span>{compact ? 'To AI LMS' : 'Send to Study Material'}</span>
      </Button>

      {/* Share / Export to AI LMS Modal */}
      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-primary" />
              Share PYQ Attempt to AI LMS Study Materials
            </DialogTitle>
            <DialogDescription className="text-xs">
              Import solutions directly into an AI LMS course so you can generate step-by-step lessons, study plans, quizzes, and chat over your mistakes.
            </DialogDescription>
          </DialogHeader>

          {sharedResult ? (
            <div className="space-y-4 py-2">
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300 text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Added to &ldquo;{sharedResult.courseTitle}&rdquo;</span>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Material <strong>{sharedResult.material.name}</strong> has been created and queued for automatic chunk indexing.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <Button asChild className="flex-1 gap-1.5 text-xs">
                  <Link href={sharedResult.materialsUrl}>
                    Open Study Materials
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="flex-1 gap-1.5 text-xs">
                  <Link href={sharedResult.learnUrl}>
                    Open Step-by-Step Learn
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleShareSubmit} className="space-y-4 py-1 text-xs">
              {/* Target AI LMS Course Selection */}
              <div className="space-y-2">
                <label className="font-semibold text-foreground block">
                  Destination AI LMS Course
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTargetMode('new')}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      targetMode === 'new'
                        ? 'border-primary bg-primary/10 font-semibold text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Create / Reuse SSC Notebook
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('existing')}
                    disabled={courses.length === 0 && !loadingCourses}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      targetMode === 'existing'
                        ? 'border-primary bg-primary/10 font-semibold text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground disabled:opacity-50'
                    }`}
                  >
                    Existing Course ({courses.length})
                  </button>
                </div>

                {targetMode === 'existing' && courses.length > 0 ? (
                  <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    value={newCourseTitle}
                    onChange={(e) => setNewCourseTitle(e.target.value)}
                    placeholder="Course title (e.g., SSC CGL PYQ Study Material)"
                    maxLength={100}
                    className="h-9 text-xs"
                  />
                )}
              </div>

              {/* Scope Picker */}
              <div className="space-y-2">
                <label className="font-semibold text-foreground block">
                  Questions Included
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScope('WRONG_AND_SKIPPED')}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      scope === 'WRONG_AND_SKIPPED'
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border bg-card text-muted-foreground'
                    }`}
                  >
                    <p className="font-semibold">Mistakes &amp; Skipped Only</p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Focused revision on weak questions
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('ALL')}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      scope === 'ALL'
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border bg-card text-muted-foreground'
                    }`}
                  >
                    <p className="font-semibold">Full Assessment &amp; Keys</p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Export every question and explanation
                    </p>
                  </button>
                </div>
              </div>

              {/* Material Name */}
              <div className="space-y-1.5">
                <label htmlFor="ssc-mat-title" className="font-semibold text-foreground block">
                  Study Material Title
                </label>
                <Input
                  id="ssc-mat-title"
                  value={materialTitle}
                  onChange={(e) => setMaterialTitle(e.target.value)}
                  maxLength={115}
                  className="h-9 text-xs"
                />
              </div>

              <DialogFooter className="flex flex-wrap sm:justify-between gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyReviewLink}
                  className="gap-1.5 text-xs"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Copied Review Link' : 'Copy Review Link'}
                </Button>

                <Button type="submit" size="sm" disabled={sharing} className="gap-1.5 text-xs">
                  {sharing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving to AI LMS...
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5" />
                      Add to Study Materials
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
