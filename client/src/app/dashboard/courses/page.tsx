'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, Course, CourseVisibility, TeachingLevel } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { CourseSubjectBanner, EmptyAtelierArt } from '@/components/ui/study-illustrations';
import { Plus, BookOpen, GraduationCap, Users, FileText, ArrowRight, AlertCircle, Search } from 'lucide-react';
import { toast } from 'sonner';

export default function CoursesPage() {
  const { getToken, user } = useAppAuth();
  const router = useRouter();

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);

  // Create course dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<CourseVisibility>('PRIVATE');
  const [buildPlanNow, setBuildPlanNow] = useState(false);
  const [starterInputType, setStarterInputType] = useState<'TOPIC' | 'SYLLABUS'>('TOPIC');
  const [starterText, setStarterText] = useState('');
  const [starterLevel, setStarterLevel] = useState<TeachingLevel>('INTERMEDIATE');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadCourses = useCallback(async (search = '') => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const page = await api.getCoursesPage(token, { search, limit: 50 });
      setCourses(page.items);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch courses');
      toast.error('Could not load courses');
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCourses(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, loadCourses]);

  const currentUserId = user?.id;
  // Prefer backend isOwner flag, fall back to client comparisons
  const ownedCourses = courses.filter(
    (c) =>
      c.isOwner ??
      (c.ownerId === currentUserId ||
        c.owner?.id === currentUserId ||
        c.owner?.email === user?.primaryEmailAddress?.emailAddress)
  );
  const enrolledCourses = courses.filter((c) => !ownedCourses.includes(c));

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Course title is required');
      return;
    }

    if (trimmedTitle.length > 100) {
      setFormError('Course title must be 100 characters or less');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const created = await api.createCourse(token, {
        title: trimmedTitle,
        description: description.trim() || undefined,
        visibility,
      });

      if (buildPlanNow && starterText.trim()) {
        try {
          await api.createCurriculumBlueprint(token, created.id, {
            sourceType: starterInputType,
            level: starterLevel,
            ...(starterInputType === 'TOPIC'
              ? { topic: starterText.trim() }
              : { syllabusText: starterText.trim() }),
          });
          toast.success(`Created "${created.title}" with step-by-step teaching outline`);
          setDialogOpen(false);
          router.push(`/dashboard/courses/${created.id}?tab=learn`);
          return;
        } catch (planErr: any) {
          toast.error(planErr?.message || 'Course created, but outline generation failed');
        }
      }

      toast.success(`Created "${created.title}"`);
      setTitle('');
      setDescription('');
      setVisibility('PRIVATE');
      setBuildPlanNow(false);
      setStarterText('');
      setDialogOpen(false);
      // Reload list
      await loadCourses(searchQuery);
    } catch (err: any) {
      setFormError(err.message || 'Failed to create course');
      toast.error(err.message || 'Failed to create course');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    const code = inviteCodeInput.trim();
    if (!code) return;
    setJoiningByCode(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');
      const res = await api.joinCourseByCode(token, code);
      toast.success(`Joined "${res.course.title}"`);
      setInviteCodeInput('');
      await loadCourses(searchQuery);
    } catch (err: any) {
      toast.error(err.message || 'Failed to join course');
    } finally {
      setJoiningByCode(false);
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto animate-fade-up">
      {/* Top Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border atelier-card bg-grid-pattern p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/12 text-primary ring-1 ring-primary/20">
              <BookOpen className="h-4 w-4" />
            </span>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">My Courses</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Courses you teach or study in, organized with generated subject covers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleJoinByCode} className="flex items-center gap-2">
            <Input
              placeholder="Invite code"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value)}
              className="h-9 w-36 text-xs uppercase"
              disabled={joiningByCode}
              maxLength={32}
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={joiningByCode || inviteCodeInput.trim().length < 4}
            >
              {joiningByCode ? 'Joining...' : 'Join'}
            </Button>
          </form>

          {/* Create Course Dialog */}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shadow-sm">
                <Plus className="h-4 w-4" />
                New Course
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px]">
              <form onSubmit={handleCreateCourse}>
                <DialogHeader>
                  <DialogTitle>New Course</DialogTitle>
                  <DialogDescription>
                    Add a title, optional overview, and visibility for your course.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                  {formError && (
                    <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label htmlFor="title" className="text-sm font-medium">
                      Course Title <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="title"
                      placeholder="e.g. Introduction to Microeconomics"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={100}
                      disabled={submitting}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="description" className="text-sm font-medium">
                      Description <span className="text-xs text-muted-foreground">(Optional)</span>
                    </label>
                    <Textarea
                      id="description"
                      placeholder="Short overview of what this course covers..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={500}
                      rows={3}
                      disabled={submitting}
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="visibility" className="text-sm font-medium">
                      Visibility
                    </label>
                    <select
                      id="visibility"
                      value={visibility}
                      onChange={(e) => setVisibility(e.target.value as CourseVisibility)}
                      disabled={submitting}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                      <option value="PRIVATE">Private — Join via invite code only</option>
                      <option value="PUBLIC">Public — Listed in Explore Courses</option>
                    </select>
                  </div>

                  <div className="space-y-2 border-t border-border pt-3">
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={buildPlanNow}
                        onChange={(e) => setBuildPlanNow(e.target.checked)}
                        disabled={submitting}
                      />
                      Build a step-by-step study outline automatically (Optional)
                    </label>

                    {buildPlanNow && (
                      <div className="space-y-2 pt-1">
                        <div className="flex gap-2">
                          <select
                            value={starterInputType}
                            onChange={(e) =>
                              setStarterInputType(e.target.value as 'TOPIC' | 'SYLLABUS')
                            }
                            disabled={submitting}
                            className="h-8 rounded border border-input bg-background px-2 text-xs"
                          >
                            <option value="TOPIC">Topic of Interest</option>
                            <option value="SYLLABUS">Paste Syllabus</option>
                          </select>
                          <select
                            value={starterLevel}
                            onChange={(e) => setStarterLevel(e.target.value as TeachingLevel)}
                            disabled={submitting}
                            className="h-8 rounded border border-input bg-background px-2 text-xs flex-1"
                          >
                            <option value="BEGINNER">Beginner</option>
                            <option value="INTERMEDIATE">Intermediate</option>
                            <option value="ADVANCED">Advanced</option>
                            <option value="EXAM_PREP">Exam Prep</option>
                          </select>
                        </div>
                        <Textarea
                          placeholder={
                            starterInputType === 'TOPIC'
                              ? 'Enter a topic, e.g., Supply and demand elasticity...'
                              : 'Paste your syllabus topics or weekly chapters...'
                          }
                          value={starterText}
                          onChange={(e) => setStarterText(e.target.value)}
                          rows={3}
                          disabled={submitting}
                          className="text-xs"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                    disabled={submitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Creating...' : 'Create Course'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Server-side Search */}
      <div className="relative max-w-sm">
        <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          placeholder="Filter your courses..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 h-9 text-sm"
        />
      </div>

      {/* Error state */}
      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => loadCourses(searchQuery)}>
            Retry
          </Button>
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="owned" className="space-y-6">
        <TabsList className="grid w-full max-w-xs grid-cols-2">
          <TabsTrigger value="owned">
            Owned ({ownedCourses.length})
          </TabsTrigger>
          <TabsTrigger value="enrolled">
            Enrolled ({enrolledCourses.length})
          </TabsTrigger>
        </TabsList>

        {/* Owned Courses Tab */}
        <TabsContent value="owned" className="space-y-4">
          {loading ? (
            <CourseSkeletonGrid />
          ) : ownedCourses.length === 0 ? (
            <EmptyState
              title="No courses created yet"
              description="Create your first course to upload notes and study materials."
              action={
                <Button onClick={() => setDialogOpen(true)} className="gap-2">
                  <Plus className="h-4 w-4" />
                  Create Course
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {ownedCourses.map((course) => (
                <CourseCard key={course.id} course={course} isOwner={true} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Enrolled Courses Tab */}
        <TabsContent value="enrolled" className="space-y-4">
          {loading ? (
            <CourseSkeletonGrid />
          ) : enrolledCourses.length === 0 ? (
            <EmptyState
              title="Not enrolled in any courses"
              description="Browse Explore to join courses shared by instructors."
              action={
                <Button asChild className="gap-2">
                  <Link href="/dashboard/explore">
                    <BookOpen className="h-4 w-4" />
                    Browse Courses
                  </Link>
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {enrolledCourses.map((course) => (
                <CourseCard key={course.id} course={course} isOwner={false} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CourseCard({ course, isOwner }: { course: Course; isOwner: boolean }) {
  return (
    <Card className="overflow-hidden flex flex-col justify-between border-border atelier-card hover:border-primary/50 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative">
        <CourseSubjectBanner title={course.title} />
        <div className="absolute top-3 left-4 right-4 flex justify-between items-center gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant={isOwner ? 'default' : 'secondary'} className="shadow-xs">
              {isOwner ? 'Instructor / Owner' : 'Enrolled'}
            </Badge>
            {course.visibility && (
              <Badge variant="outline" className="text-[10px] bg-card/90 backdrop-blur-sm">
                {course.visibility === 'PUBLIC' ? 'Public' : 'Private'}
              </Badge>
            )}
          </div>
          <span className="text-[11px] font-medium rounded-full bg-card/90 border border-border/80 px-2 py-0.5 text-muted-foreground flex items-center gap-1 backdrop-blur-sm">
            <Users className="h-3 w-3 text-primary" />
            {course._count?.enrollments ?? 0}
          </span>
        </div>
      </div>
      <CardHeader className="pt-4">
        <CardTitle className="text-lg line-clamp-1">{course.title}</CardTitle>
        <CardDescription className="line-clamp-2 min-h-[2.5rem]">
          {course.description || 'No description provided.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-0 text-xs text-muted-foreground space-y-1">
        <div className="flex items-center gap-1.5">
          <GraduationCap className="h-3.5 w-3.5 text-primary" />
          <span>Instructor: {course.owner?.name || 'You'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5" />
          <span>{course._count?.materials ?? 0} study materials uploaded</span>
        </div>
      </CardContent>

      <CardFooter className="pt-2 border-t border-border/50">
        <Button variant="secondary" size="sm" className="w-full gap-2 group" asChild>
          <Link href={`/dashboard/courses/${course.id}`}>
            Open Course
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

function CourseSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {[1, 2, 3].map((i) => (
        <Card key={i} className="space-y-4 p-5">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-10 w-full" />
          <div className="pt-4 border-t border-border">
            <Skeleton className="h-8 w-full" />
          </div>
        </Card>
      ))}
    </div>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 py-14 px-4 text-center">
      <EmptyAtelierArt className="mb-3" />
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-sm mt-1 mb-6">{description}</p>
      {action}
    </div>
  );
}
