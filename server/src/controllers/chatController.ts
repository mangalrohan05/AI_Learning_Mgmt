import { Request, Response, NextFunction } from 'express';
import { chatService } from '../services/chatService';

export class ChatController {
  public async chat(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await chatService.chatCourse(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async listThreads(req: Request, res: Response, next: NextFunction) {
    try {
      const threads = await chatService.listThreads(
        req.params.id as string,
        req.user!.id
      );
      res.json(threads);
    } catch (error) {
      next(error);
    }
  }

  public async getThread(req: Request, res: Response, next: NextFunction) {
    try {
      const thread = await chatService.getThread(
        req.params.id as string,
        req.params.threadId as string,
        req.user!.id
      );
      res.json(thread);
    } catch (error) {
      next(error);
    }
  }

  public async deleteThread(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await chatService.deleteThread(
        req.params.id as string,
        req.params.threadId as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const chatController = new ChatController();
