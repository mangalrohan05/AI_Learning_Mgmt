import { Request, Response, NextFunction } from 'express';
import { curriculumService } from '../services/curriculumService';

export class CurriculumController {
  public async createBlueprint(req: Request, res: Response, next: NextFunction) {
    try {
      const track = await curriculumService.createBlueprint(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.status(201).json(track);
    } catch (error) {
      next(error);
    }
  }

  public async listTracks(req: Request, res: Response, next: NextFunction) {
    try {
      const tracks = await curriculumService.listTracksForCourse(
        req.params.id as string,
        req.user!.id
      );
      res.json(tracks);
    } catch (error) {
      next(error);
    }
  }

  public async updateTrackUnits(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await curriculumService.updateTrackUnits(
        req.params.id as string,
        req.params.trackId as string,
        req.user!.id,
        req.body.units
      );
      res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  public async deleteTrack(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await curriculumService.deleteTrack(
        req.params.id as string,
        req.params.trackId as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async getUnit(req: Request, res: Response, next: NextFunction) {
    try {
      const unit = await curriculumService.getLessonUnit(
        req.params.unitId as string,
        req.user!.id
      );
      res.json(unit);
    } catch (error) {
      next(error);
    }
  }

  public async streamUnit(req: Request, res: Response, next: NextFunction) {
    const abortController = new AbortController();
    req.on('close', () => {
      abortController.abort();
    });

    let headersWritten = false;
    const sendEvent = (event: string, data: unknown) => {
      if (abortController.signal.aborted) return;
      if (!headersWritten) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
        headersWritten = true;
      }
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const force = req.body?.force === true || req.query?.force === 'true';
      await curriculumService.streamLessonUnit(
        req.params.unitId as string,
        req.user!.id,
        {
          force,
          signal: abortController.signal,
          sendEvent,
        }
      );
      if (headersWritten && !abortController.signal.aborted) {
        res.end();
      }
    } catch (error: any) {
      if (headersWritten) {
        if (!abortController.signal.aborted) {
          res.write(
            `event: error\ndata: ${JSON.stringify({ error: error?.message || 'Lesson streaming failed' })}\n\n`
          );
          res.end();
        }
        return;
      }
      next(error);
    }
  }

  public async addDeepDive(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await curriculumService.addDeepDive(
        req.params.unitId as string,
        req.user!.id,
        req.body
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  public async completeUnit(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await curriculumService.completeUnit(
        req.params.unitId as string,
        req.user!.id,
        req.body?.answers
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async askDoubt(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await curriculumService.askDoubt(
        req.params.unitId as string,
        req.user!.id,
        req.body
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const curriculumController = new CurriculumController();
