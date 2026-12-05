import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import { materialService } from '../services/materialService';
import { jobQueue } from '../services/jobQueue';
import { parseListQuery, sendListResponse } from '../lib/pagination';

export class MaterialController {
  public async getMaterials(req: Request, res: Response, next: NextFunction) {
    try {
      const query = parseListQuery(req.query as Record<string, unknown>);
      const { items, total } = await materialService.listCourseMaterials(
        req.params.courseId as string,
        req.user!.id,
        query
      );
      sendListResponse(res, query, items, total);
    } catch (error) {
      next(error);
    }
  }

  public async streamFile(req: Request, res: Response, next: NextFunction) {
    try {
      const { signedUrl, fullPath, buffer, fileName, mimeType, size } =
        await materialService.getMaterialForDownload(
          req.params.materialId as string,
          req.user!.id
        );

      if (signedUrl) {
        res.redirect(302, signedUrl);
        return;
      }

      const encodedName = encodeURIComponent(fileName);
      res.setHeader('Content-Type', mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${fileName.replace(/"/g, '')}"; filename*=UTF-8''${encodedName}`
      );
      res.setHeader('Content-Length', size);

      if (buffer) {
        res.send(buffer);
        return;
      }

      const stream = fs.createReadStream(fullPath);
      stream.on('error', (err) => next(err));
      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  public async uploadMaterial(req: Request, res: Response, next: NextFunction) {
    try {
      const material = await materialService.uploadMaterial(
        req.params.courseId as string,
        req.user!.id,
        req.file
      );

      await jobQueue.enqueue('PROCESS_MATERIAL', material.id);

      res.status(201).json(material);
    } catch (error) {
      next(error);
    }
  }

  public async createTextMaterial(req: Request, res: Response, next: NextFunction) {
    try {
      const material = await materialService.createTextMaterial(
        req.params.courseId as string,
        req.user!.id,
        req.body
      );

      await jobQueue.enqueue('PROCESS_MATERIAL', material.id);

      res.status(201).json(material);
    } catch (error) {
      next(error);
    }
  }

  public async summarizeMaterial(req: Request, res: Response, next: NextFunction) {
    try {
      const force = req.body?.force === true || req.query?.force === 'true';
      const result = await materialService.summarizeMaterial(
        req.params.materialId as string,
        req.user!.id,
        undefined,
        force
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async getReader(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await materialService.getMaterialReader(
        req.params.materialId as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async deleteMaterial(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await materialService.deleteMaterial(
        req.params.materialId as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/materials/:materialId/reprocess
   * Re-runs durable background processing for a FAILED or PENDING material.
   */
  public async reprocessMaterial(req: Request, res: Response, next: NextFunction) {
    try {
      const { materialId } = req.params as { materialId: string };
      const userId = req.user!.id;

      const { prisma } = await import('../lib/prisma');
      const material = await prisma.material.findUnique({
        where: { id: materialId },
        include: { course: { select: { ownerId: true } } },
      });

      if (!material) {
        res.status(404).json({ error: 'Material not found' });
        return;
      }
      if (material.uploaderId !== userId && material.course.ownerId !== userId) {
        res.status(403).json({ error: 'Access denied: Only the uploader or course owner can reprocess' });
        return;
      }

      await prisma.material.update({
        where: { id: materialId },
        data: { status: 'PENDING', failureReason: null },
      });

      await jobQueue.enqueue('PROCESS_MATERIAL', materialId);

      res.json({ success: true, message: 'Reprocessing queued', status: 'PENDING' });
    } catch (error) {
      next(error);
    }
  }
}

export const materialController = new MaterialController();
