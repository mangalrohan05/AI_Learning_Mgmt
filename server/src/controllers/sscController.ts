import { Request, Response, NextFunction } from 'express';
import { sscBankService } from '../services/sscBankService';
import { sscCutoffService } from '../services/sscCutoffService';
import { sscExamService } from '../services/sscExamService';

export class SscController {
  public async getDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await sscExamService.getDashboardData(req.user!.id);
      res.json(data);
    } catch (err) {
      next(err);
    }
  }

  public async getPoolStats(_req: Request, res: Response, next: NextFunction) {
    try {
      await sscBankService.ensureLoadedAndSynced();
      res.json(sscBankService.getPoolStats());
    } catch (err) {
      next(err);
    }
  }

  public async getBankQuestions(req: Request, res: Response, next: NextFunction) {
    try {
      await sscBankService.ensureLoadedAndSynced();
      const result = sscBankService.listBankQuestions(req.query as any);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async getCutoffs(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await sscCutoffService.getCutoffs();
      res.json(data);
    } catch (err) {
      next(err);
    }
  }

  public async refreshCutoffs(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await sscCutoffService.refreshOnlineCutoffs();
      res.json(data);
    } catch (err) {
      next(err);
    }
  }

  public async startAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.startOrResumeAttempt(
        req.user!.id,
        req.body
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  public async getAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.getAttemptPayloadOrAutoFinalize(
        req.params.attemptId as string,
        req.user!.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async saveAnswer(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.saveAnswerProgress(
        req.params.attemptId as string,
        req.user!.id,
        req.body
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async advanceSection(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.advanceTier2Section(
        req.params.attemptId as string,
        req.user!.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async recordViolation(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.recordViolation(
        req.params.attemptId as string,
        req.user!.id,
        req.body.type
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async submitAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.finalizeAttempt(
        req.params.attemptId as string,
        req.user!.id,
        req.body?.reason || 'COMPLETED',
        req.body?.responses
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async getReview(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.getAttemptReview(
        req.params.attemptId as string,
        req.user!.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async exportAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const format = (req.query.format as 'md' | 'txt' | 'csv' | 'html' | 'json') || 'md';
      const exported = await sscExamService.exportAttemptAssessment(
        req.params.attemptId as string,
        req.user!.id,
        format
      );
      const safeName = exported.fileName.replace(/"/g, '');
      res.setHeader('Content-Type', exported.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
      );
      res.send(exported.content);
    } catch (err) {
      next(err);
    }
  }

  public async shareToMaterial(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await sscExamService.shareAttemptToCourseMaterial(
        req.params.attemptId as string,
        req.user!.id,
        req.body
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
}

export const sscController = new SscController();
