import { Request, Response, NextFunction } from 'express';
import { studyPlanService } from '../services/studyPlanService';

export class StudyPlanController {
  public async createOrReplace(req: Request, res: Response, next: NextFunction) {
    try {
      const plan = await studyPlanService.createOrReplaceStudyPlan(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.status(201).json(plan);
    } catch (error) {
      next(error);
    }
  }

  public async replanFromEvaluation(req: Request, res: Response, next: NextFunction) {
    try {
      const plan = await studyPlanService.replanFromEvaluation(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.status(201).json(plan);
    } catch (error) {
      next(error);
    }
  }

  public async getPlan(req: Request, res: Response, next: NextFunction) {
    try {
      const plan = await studyPlanService.getStudyPlan(
        req.params.id as string,
        req.user!.id
      );
      res.json(plan);
    } catch (error) {
      next(error);
    }
  }

  public async listPlans(req: Request, res: Response, next: NextFunction) {
    try {
      const plans = await studyPlanService.listStudyPlans(
        req.params.id as string,
        req.user!.id
      );
      res.json(plans);
    } catch (error) {
      next(error);
    }
  }

  public async toggleTask(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await studyPlanService.toggleScheduleTask(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  public async deletePlan(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await studyPlanService.deleteStudyPlan(
        req.params.id as string,
        req.params.planId as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const studyPlanController = new StudyPlanController();
