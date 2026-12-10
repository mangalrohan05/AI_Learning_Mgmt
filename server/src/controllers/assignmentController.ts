import { Request, Response, NextFunction } from 'express';
import { assignmentService } from '../services/assignmentService';
import { parseListQuery, sendListResponse } from '../lib/pagination';

export class AssignmentController {
  public async generate(req: Request, res: Response, next: NextFunction) {
    try {
      const assignment = await assignmentService.generateAssignment(
        req.params.id as string,
        req.user!.id,
        req.body || {}
      );
      res.status(201).json(assignment);
    } catch (error) {
      next(error);
    }
  }

  public async submitAssigned(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await assignmentService.submitAssignedWork(
        req.params.id as string,
        req.params.assignmentId as string,
        req.user!.id,
        {
          text: req.body?.text,
          file: req.file,
        }
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async evaluate(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await assignmentService.evaluateAssignment(
        req.params.id as string,
        req.user!.id,
        {
          title: req.body.title,
          text: req.body.text,
          file: req.file,
        }
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  public async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = parseListQuery(req.query as Record<string, unknown>);
      const { items, total } = await assignmentService.listAssignmentsPage(
        req.params.id as string,
        req.user!.id,
        query
      );
      sendListResponse(res, query, items, total);
    } catch (error) {
      next(error);
    }
  }

  public async deleteAssignment(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await assignmentService.deleteAssignment(
        req.params.id as string,
        req.params.assignmentId as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const assignmentController = new AssignmentController();
