import { Request, Response, NextFunction } from 'express';
import { GateStreamValue } from '../lib/gateConstants';
import { GateExportFormat } from '../lib/gateExport';
import { gateBankService } from '../services/gateBankService';
import { gateCutoffService } from '../services/gateCutoffService';
import { gateExamService } from '../services/gateExamService';

export class GateController {
  public async getDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const stream = (req.query.stream === 'DA' ? 'DA' : 'CSE') as GateStreamValue;
      const data = await gateExamService.getDashboardData(req.user!.id, stream);
      res.json(data);
    } catch (err) {
      next(err);
    }
  }

  public async getPoolStats(_req: Request, res: Response, next: NextFunction) {
    try {
      await gateBankService.ensureLoadedAndSynced();
      res.json(gateBankService.getPoolStats());
    } catch (err) {
      next(err);
    }
  }

  public async getYearPapers(req: Request, res: Response, next: NextFunction) {
    try {
      await gateBankService.ensureLoadedAndSynced();
      const stream =
        req.query.stream === 'CSE' || req.query.stream === 'DA'
          ? (req.query.stream as GateStreamValue)
          : undefined;
      res.json({ papers: gateBankService.listAvailableYearPapers(stream) });
    } catch (err) {
      next(err);
    }
  }

  public async getBankQuestions(req: Request, res: Response, next: NextFunction) {
    try {
      await gateBankService.ensureLoadedAndSynced();
      res.json(gateBankService.queryQuestionBank(req.query as any));
    } catch (err) {
      next(err);
    }
  }

  public async getCutoffs(_req: Request, res: Response, next: NextFunction) {
    try {
      res.json(await gateCutoffService.getCutoffs());
    } catch (err) {
      next(err);
    }
  }

  public async refreshCutoffs(_req: Request, res: Response, next: NextFunction) {
    try {
      res.json(await gateCutoffService.refreshBenchmarks());
    } catch (err) {
      next(err);
    }
  }

  public async startAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await gateExamService.startOrResumeAttempt(req.user!.id, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  public async getAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await gateExamService.getAttemptPayloadOrAutoFinalize(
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
      const result = await gateExamService.saveAnswerProgress(
        req.params.attemptId as string,
        req.user!.id,
        req.body
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  public async recordViolation(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await gateExamService.recordViolation(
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
      const result = await gateExamService.finalizeAttempt(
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
      const result = await gateExamService.getAttemptReview(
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
      const format = (req.query.format as GateExportFormat) || 'md';
      const exported = await gateExamService.exportAttemptAssessment(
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
      const result = await gateExamService.shareAttemptToCourseMaterial(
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

export const gateController = new GateController();
