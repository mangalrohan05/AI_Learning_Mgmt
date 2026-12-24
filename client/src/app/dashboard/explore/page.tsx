'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAppAuth } from '@/components/auth/guest-auth-provider';
import Link from 'next/link';
import { api, ExploreCourse } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { CourseSubjectBanner, EmptyAtelierArt } from '@/components/ui/study-illustrations';
import { Compass, GraduationCap, AlertCircle, BookOpen, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

const PAGE_LIMIT = 12;

export default function ExploreCoursesPage() {
  const { getToken } = useAppAuth();
  const [courses, setCourses] = useState<ExploreCourse[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const loadExploreCourses = useCallback(
    async (search = '', targetPage = 1) => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) return;
        const data = await api.getExploreCoursesPage(token, {
          search,
          page: targetPage,
          limit: PAGE_LIMIT,
        });
        setCourses(data.items);
        setTotal(data.total);
        setPage(data.page);
        setTotalPages(data.totalPages);
      } catch (err: any) {
        setError(err.message || 'Failed to load courses');
        toast.error('Could not load explore courses');
      } finally {
        setLoading(false);
      }
    },
    [getToken]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadExploreCourses(searchQuery, page);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, page, loadExploreCourses]);

  async function handleEnroll(course: ExploreCourse) {
    setEnrollingId(course.id);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      await api.enrollCourse(token, course.id);
      toast.success(`Enrolled in ${course.title}`);

      setCourses((prev) =>
        prev.map((c) => (c.id === course.id ? { ...c, isEnrolled: true } : c))
      );
    } catch (err: any) {
      toast.error(err.message || 'Failed to enroll');
    } finally {
      setEnrollingId(null);
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto animate-fade-up">
      {/* Textured Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border atelier-card bg-grid-pattern p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/12 text-primary ring-1 ring-primary/20">
              <Compass className="h-4 w-4" />
            </span>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Explore Courses</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Browse public courses and join with one click.
          </p>
        </div>

        <Button variant="outline" className="bg-card/85" asChild>
          <Link href="/dashboard/courses" className="gap-2">
            <BookOpen className="h-4 w-4" />
            My Courses
          </Link>
        </Button>
      </div>

      {/* Server-side Search Bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="relative max-w-md w-full">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            placeholder="Search public courses by title, description, or instructor..."
            value={searchQuery}
            onChange={(e) => {
              setPage(1);
              setSearchQuery(e.target.value);
            }}
            className="pl-9 h-9 text-sm"
          />
        </div>
        {!loading && total > 0 && (
          <span className="text-xs text-muted-foreground">{total} available</span>
        )}
      </div>

      {/* Error state */}
      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => loadExploreCourses(searchQuery, page)}>
            Retry
          </Button>
        </div>
      )}

      {/* Course List / Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-5 space-y-4">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-6 w-4/5" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-9 w-full" />
            </Card>
          ))}
        </div>
      ) : courses.length === 0 ? (
        searchQuery.trim() ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-14 px-4 text-center">
            <p className="text-sm font-semibold">No courses match &ldquo;{searchQuery.trim()}&rdquo;</p>
            <p className="text-xs text-muted-foreground mt-1 mb-4">
              Try a different keyword or clear the search filter.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setPage(1);
              }}
            >
              Clear search
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 px-4 text-center bg-card/60">
            <EmptyAtelierArt className="mb-3" />
            <h3 className="text-base font-semibold">No public courses yet</h3>
            <p className="text-sm text-muted-foreground max-w-sm mt-1 mb-6">
              Create a public course or switch an existing course to Public to list it here.
            </p>
            <Button asChild>
              <Link href="/dashboard/courses">Go to My Courses</Link>
            </Button>
          </div>
        )
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.map((course) => {
              const isEnrolling = enrollingId === course.id;
              return (
                <Card
                  key={course.id}
                  className="overflow-hidden flex flex-col justify-between border-border atelier-card hover:border-primary/45 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="relative">
                    <CourseSubjectBanner title={course.title} />
                    <div className="absolute top-3 left-4 flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10.5px] bg-card/90 backdrop-blur-sm">
                        {course.isOwner
                          ? 'Your Course'
                          : course.isEnrolled
                            ? 'Enrolled'
                            : 'Public Course'}
                      </Badge>
                    </div>
                  </div>
                  <CardHeader className="pt-4">
                    <CardTitle className="text-lg line-clamp-1">
                      {course.title}
                    </CardTitle>
                    <CardDescription className="line-clamp-2 min-h-[2.5rem]">
                      {course.description || 'No description provided.'}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="pt-0 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <GraduationCap className="h-3.5 w-3.5 text-primary" />
                      <span>Instructor: {course.owner?.name || 'Instructor'}</span>
                    </div>
                  </CardContent>

                  <CardFooter className="pt-2 border-t border-border/50">
                    {course.isOwner || course.isEnrolled ? (
                      <Button variant="outline" className="w-full" asChild>
                        <Link href={`/dashboard/courses/${course.id}`}>Open Course</Link>
                      </Button>
                    ) : (
                      <Button
                        className="w-full gap-2"
                        disabled={isEnrolling}
                        onClick={() => handleEnroll(course)}
                      >
                        {isEnrolling ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Enrolling...
                          </>
                        ) : (
                          'Enroll in Course'
                        )}
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-xs text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
