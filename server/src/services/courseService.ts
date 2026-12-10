import crypto from 'crypto';
import { CourseUploadPolicy, CourseVisibility, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import type { ParsedListQuery } from '../lib/pagination';

export class CourseService {
  /**
   * Generates a unique 8-character uppercase alphanumeric invite code.
   */
  private async generateUniqueInviteCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase();
      const existing = await prisma.course.findUnique({
        where: { inviteCode: code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    return `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`
      .slice(-8)
      .toUpperCase();
  }

  /**
   * List courses the user owns or is enrolled in, with optional search & pagination.
   */
  public async listUserCourses(userId: string, query?: ParsedListQuery) {
    const searchFilter: Prisma.CourseWhereInput | undefined = query?.search
      ? {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
            { owner: { name: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : undefined;

    const where: Prisma.CourseWhereInput = {
      AND: [
        {
          OR: [
            { ownerId: userId },
            { enrollments: { some: { userId } } },
          ],
        },
        ...(searchFilter ? [searchFilter] : []),
      ],
    };

    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where,
        include: {
          owner: {
            select: { id: true, name: true, email: true },
          },
          _count: {
            select: { materials: true, enrollments: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        ...(query?.paginated ? { skip: query.skip, take: query.limit } : {}),
      }),
      prisma.course.count({ where }),
    ]);

    const items = courses.map((c) => {
      const isOwner = c.ownerId === userId;
      return {
        ...c,
        inviteCode: isOwner ? c.inviteCode : undefined,
        isOwner,
      };
    });

    return { items, total };
  }

  public async getUserCourses(userId: string) {
    const { items } = await this.listUserCourses(userId);
    return items;
  }

  /**
   * List PUBLIC courses for Explore (including courses the user owns or joined,
   * with `isOwner` / `isEnrolled` flags, or restricted via `availableOnly`).
   */
  public async listExploreCourses(
    userId: string,
    query?: ParsedListQuery,
    options?: { availableOnly?: boolean }
  ) {
    const searchFilter: Prisma.CourseWhereInput | undefined = query?.search
      ? {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
            { owner: { name: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : undefined;

    const where: Prisma.CourseWhereInput = {
      AND: [
        { visibility: CourseVisibility.PUBLIC },
        ...(options?.availableOnly
          ? [{ ownerId: { not: userId } }, { enrollments: { none: { userId } } }]
          : []),
        ...(searchFilter ? [searchFilter] : []),
      ],
    };

    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where,
        select: {
          id: true,
          title: true,
          description: true,
          visibility: true,
          ownerId: true,
          owner: {
            select: {
              name: true,
            },
          },
          enrollments: {
            where: { userId },
            select: { id: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        ...(query?.paginated ? { skip: query.skip, take: query.limit } : {}),
      }),
      prisma.course.count({ where }),
    ]);

    const items = courses.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      visibility: c.visibility,
      owner: c.owner,
      isOwner: c.ownerId === userId,
      isEnrolled: c.enrollments.length > 0,
    }));

    return { items, total };
  }

  public async getExploreCourses(userId: string, options?: { availableOnly?: boolean }) {
    const { items } = await this.listExploreCourses(userId, undefined, options);
    return items;
  }

  /**
   * Create a new course where creator is the owner. Defaults to PRIVATE.
   */
  public async createCourse(
    userId: string,
    data: {
      title: string;
      description?: string;
      visibility?: CourseVisibility;
      uploadPolicy?: CourseUploadPolicy;
    }
  ) {
    const inviteCode = await this.generateUniqueInviteCode();
    const course = await prisma.course.create({
      data: {
        title: data.title,
        description: data.description,
        visibility: data.visibility ?? CourseVisibility.PRIVATE,
        uploadPolicy: data.uploadPolicy ?? CourseUploadPolicy.COLLABORATIVE,
        inviteCode,
        ownerId: userId,
      },
      include: {
        owner: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return {
      ...course,
      isOwner: true,
    };
  }

  /**
   * Get single course details with owner or enrolled permission check
   */
  public async getCourseById(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        owner: {
          select: { id: true, name: true, email: true },
        },
        enrollments: {
          select: { userId: true, enrolledAt: true },
        },
        materials: {
          include: {
            uploader: {
              select: { id: true, name: true, email: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: { enrollments: true, materials: true },
        },
      },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    const isOwner = course.ownerId === userId;
    const isEnrolled = course.enrollments.some((e) => e.userId === userId);

    if (!isOwner && !isEnrolled) {
      throw new AppError(403, 'Access denied: You must be enrolled or the course owner');
    }

    return {
      ...course,
      inviteCode: isOwner ? course.inviteCode : undefined,
      isOwner,
    };
  }

  /**
   * Update course (Owner only)
   */
  public async updateCourse(
    courseId: string,
    userId: string,
    data: {
      title?: string;
      description?: string;
      visibility?: CourseVisibility;
      uploadPolicy?: CourseUploadPolicy;
    }
  ) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    if (course.ownerId !== userId) {
      throw new AppError(403, 'Access denied: Only the course owner can modify this course');
    }

    const updated = await prisma.course.update({
      where: { id: courseId },
      data,
    });

    return {
      ...updated,
      isOwner: true,
    };
  }

  /**
   * Regenerates a course's invite code (Owner only)
   */
  public async regenerateInviteCode(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, ownerId: true },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    if (course.ownerId !== userId) {
      throw new AppError(403, 'Access denied: Only the course owner can regenerate the invite code');
    }

    const inviteCode = await this.generateUniqueInviteCode();
    await prisma.course.update({
      where: { id: courseId },
      data: { inviteCode },
    });

    return { inviteCode };
  }

  /**
   * Delete course (Owner only)
   */
  public async deleteCourse(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    if (course.ownerId !== userId) {
      throw new AppError(403, 'Access denied: Only the course owner can delete this course');
    }

    await prisma.course.delete({
      where: { id: courseId },
    });

    return { success: true, message: 'Course deleted successfully' };
  }

  /**
   * Enroll in a PUBLIC course (non-owner only, prevents duplicate)
   */
  public async enrollInCourse(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        enrollments: {
          where: { userId },
        },
      },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    if (course.ownerId === userId) {
      throw new AppError(400, 'Course owner cannot enroll in their own course');
    }

    if (course.enrollments.length > 0) {
      throw new AppError(400, 'Already enrolled in this course');
    }

    if (course.visibility === CourseVisibility.PRIVATE) {
      throw new AppError(403, 'This course is private. Enter an invite code to join.');
    }

    return prisma.enrollment.create({
      data: {
        courseId,
        userId,
      },
    });
  }

  /**
   * Join a PUBLIC or PRIVATE course using its invite code
   */
  public async joinByInviteCode(userId: string, rawCode: string) {
    const inviteCode = rawCode.trim().toUpperCase();
    if (!inviteCode) {
      throw new AppError(400, 'Invite code is required');
    }

    const course = await prisma.course.findUnique({
      where: { inviteCode },
      include: {
        enrollments: { where: { userId } },
      },
    });

    if (!course) {
      throw new AppError(404, 'Invalid invite code. Please check the code and try again.');
    }

    if (course.ownerId === userId) {
      throw new AppError(400, 'You already own this course');
    }

    if (course.enrollments.length > 0) {
      throw new AppError(400, 'Already enrolled in this course');
    }

    const enrollment = await prisma.enrollment.create({
      data: {
        courseId: course.id,
        userId,
      },
    });

    return {
      enrollment,
      course: {
        id: course.id,
        title: course.title,
        visibility: course.visibility,
      },
    };
  }

  /**
   * Lists enrolled students for a course (Course owner only)
   */
  public async getCourseMembers(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        enrollments: {
          orderBy: { enrolledAt: 'asc' },
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    if (course.ownerId !== userId) {
      throw new AppError(403, 'Access denied: Only the course owner can view the member roster');
    }

    return {
      owner: course.owner,
      uploadPolicy: course.uploadPolicy,
      visibility: course.visibility,
      members: course.enrollments.map((e) => ({
        userId: e.user.id,
        name: e.user.name,
        email: e.user.email,
        enrolledAt: e.enrolledAt,
      })),
    };
  }

  /**
   * Removes an enrolled student from a course (Course owner only)
   */
  public async removeCourseMember(courseId: string, memberUserId: string, ownerUserId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, ownerId: true },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    if (course.ownerId !== ownerUserId) {
      throw new AppError(403, 'Access denied: Only the course owner can remove members');
    }

    if (memberUserId === course.ownerId) {
      throw new AppError(400, 'Cannot remove the course owner');
    }

    const deleted = await prisma.enrollment.deleteMany({
      where: { courseId, userId: memberUserId },
    });

    if (deleted.count === 0) {
      throw new AppError(404, 'Student is not enrolled in this course');
    }

    return { success: true, message: 'Member removed from course' };
  }

  /**
   * Unenroll from a course (enrolled non-owners only)
   */
  public async unenrollFromCourse(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, ownerId: true },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    if (course.ownerId === userId) {
      throw new AppError(400, 'Course owner cannot unenroll from their own course');
    }

    const deleted = await prisma.enrollment.deleteMany({
      where: { courseId, userId },
    });

    if (deleted.count === 0) {
      throw new AppError(400, 'You are not enrolled in this course');
    }

    return { success: true, message: 'Unenrolled from course' };
  }
}

export const courseService = new CourseService();
