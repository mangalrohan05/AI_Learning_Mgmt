import { prisma } from './prisma';

/**
 * Best-effort enrolls a newly initialized learner (Clerk signup or guest) in up to 5 starter
 * showcase courses so first-time workspaces are never empty.
 */
export async function enrollInStarterCourses(userId: string): Promise<void> {
  try {
    const starterCourses = await prisma.course.findMany({
      where: {
        id: { startsWith: 'seed_course_' },
        visibility: 'PUBLIC',
      },
      select: { id: true },
    });
    if (starterCourses.length > 0) {
      await prisma.enrollment.createMany({
        data: starterCourses.slice(0, 5).map((c) => ({ userId, courseId: c.id })),
        skipDuplicates: true,
      });
    }
  } catch {
    // Non-fatal in minimal test/empty environments
  }
}

/**
 * Safely syncs or relinks a Clerk user record without triggering Prisma P2002
 * unique-constraint errors when an email already exists under a prior clerkId
 * or when parallel API requests race during initial sign-in.
 */
export async function syncClerkUserSafely(params: {
  clerkId: string;
  email: string;
  name: string;
}) {
  const { clerkId, email, name } = params;

  // 1. Check whether another row already holds this email (e.g. changed Clerk sub ID)
  const existingByEmail = await prisma.user.findUnique({
    where: { email },
  });

  if (existingByEmail && existingByEmail.clerkId !== clerkId) {
    return await prisma.user.update({
      where: { id: existingByEmail.id },
      data: {
        clerkId,
        name: existingByEmail.name || name,
      },
    });
  }

  // 2. Upsert by clerkId, recovering cleanly from concurrent P2002 races
  try {
    const user = await prisma.user.upsert({
      where: { clerkId },
      update: { email, name },
      create: { clerkId, email, name, role: 'STUDENT' },
    });
    if (!existingByEmail) {
      await enrollInStarterCourses(user.id);
    }
    return user;
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const byClerk = await prisma.user.findUnique({ where: { clerkId } });
      if (byClerk) return byClerk;

      const byEmail = await prisma.user.findUnique({ where: { email } });
      if (byEmail) {
        return await prisma.user.update({
          where: { id: byEmail.id },
          data: {
            clerkId,
            name: byEmail.name || name,
          },
        });
      }
    }
    throw err;
  }
}
