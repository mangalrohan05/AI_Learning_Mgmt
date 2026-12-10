import { Request, Response, NextFunction } from 'express';
import { courseService } from '../services/courseService';
import { parseListQuery, sendListResponse } from '../lib/pagination';

export class CourseController {
  public async getCourses(req: Request, res: Response, next: NextFunction) {
    try {
      const query = parseListQuery(req.query as Record<string, unknown>);
      const { items, total } = await courseService.listUserCourses(req.user!.id, query);
      sendListResponse(res, query, items, total);
    } catch (error) {
      next(error);
    }
  }

  public async getExploreCourses(req: Request, res: Response, next: NextFunction) {
    try {
      const query = parseListQuery(req.query as Record<string, unknown>);
      const availableOnly = req.query.availableOnly === 'true';
      const { items, total } = await courseService.listExploreCourses(
        req.user!.id,
        query,
        { availableOnly }
      );
      sendListResponse(res, query, items, total);
    } catch (error) {
      next(error);
    }
  }

  public async createCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const course = await courseService.createCourse(req.user!.id, req.body);
      res.status(201).json(course);
    } catch (error) {
      next(error);
    }
  }

  public async getCourseById(req: Request, res: Response, next: NextFunction) {
    try {
      const course = await courseService.getCourseById(req.params.id as string, req.user!.id);
      res.json(course);
    } catch (error) {
      next(error);
    }
  }

  public async updateCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await courseService.updateCourse(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  public async regenerateInviteCode(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await courseService.regenerateInviteCode(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async deleteCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await courseService.deleteCourse(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async enrollInCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const enrollment = await courseService.enrollInCourse(
        req.params.id as string,
        req.user!.id
      );
      res.status(201).json(enrollment);
    } catch (error) {
      next(error);
    }
  }

  public async joinByInviteCode(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await courseService.joinByInviteCode(
        req.user!.id,
        req.body.inviteCode
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  public async unenrollFromCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await courseService.unenrollFromCourse(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async getMembers(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await courseService.getCourseMembers(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async removeMember(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await courseService.removeCourseMember(
        req.params.id as string,
        req.params.memberId as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const courseController = new CourseController();
