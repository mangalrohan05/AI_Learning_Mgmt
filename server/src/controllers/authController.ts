import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { signGuestToken } from '../lib/guestAuth';

export class AuthController {
  public async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      res.json({
        id: user.id,
        clerkId: user.clerkId,
        email: user.email,
        name: user.name,
        role: user.role,
        isGuest: user.clerkId.startsWith('guest_'),
        createdAt: user.createdAt,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/guest
   * Issues a signed ephemeral guest token & creates an isolated Guest User record
   * pre-enrolled in public showcase courses (stored client-side in localStorage).
   */
  public async createGuestSession(_req: Request, res: Response, next: NextFunction) {
    try {
      const guestClerkId = `guest_${crypto.randomBytes(8).toString('hex')}`;
      const user = await prisma.user.create({
        data: {
          clerkId: guestClerkId,
          email: `${guestClerkId}@guest.local`,
          name: 'Guest Learner',
          role: 'STUDENT',
        },
      });

      // Best-effort enroll in public showcase seed courses if present
      try {
        const starterCourses = await prisma.course.findMany({
          where: {
            id: { in: ['seed_course_ml_01', 'seed_course_ds_01'] },
            visibility: 'PUBLIC',
          },
          select: { id: true },
        });
        if (starterCourses.length > 0) {
          await prisma.enrollment.createMany({
            data: starterCourses.map((c) => ({ userId: user.id, courseId: c.id })),
            skipDuplicates: true,
          });
        }
      } catch {
        // Non-fatal if starter courses are absent
      }

      const { token, expiresAt } = signGuestToken(guestClerkId);

      res.status(201).json({
        token,
        expiresAt,
        user: {
          id: user.id,
          clerkId: user.clerkId,
          email: user.email,
          name: user.name,
          role: user.role,
          isGuest: true,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
