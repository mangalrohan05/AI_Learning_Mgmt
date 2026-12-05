import { Request, Response, NextFunction } from 'express';
import { quizService } from '../services/quizService';
import { parseListQuery, sendListResponse } from '../lib/pagination';

export class QuizController {
  public async generateQuiz(req: Request, res: Response, next: NextFunction) {
    try {
      const quiz = await quizService.generateQuiz(
        req.params.id as string,
        req.user!.id,
        req.body
      );
      res.status(quiz.status === 'GENERATING' ? 202 : 201).json(quiz);
    } catch (error) {
      next(error);
    }
  }

  public async listQuizzes(req: Request, res: Response, next: NextFunction) {
    try {
      const query = parseListQuery(req.query as Record<string, unknown>);
      const { items, total } = await quizService.listQuizzesPage(
        req.params.id as string,
        req.user!.id,
        query
      );
      sendListResponse(res, query, items, total);
    } catch (error) {
      next(error);
    }
  }

  public async getQuizForTaking(req: Request, res: Response, next: NextFunction) {
    try {
      const quiz = await quizService.getQuizForTaking(
        req.params.id as string,
        req.user!.id
      );
      res.json(quiz);
    } catch (error) {
      next(error);
    }
  }

  public async submitAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await quizService.submitQuizAttempt(
        req.params.id as string,
        req.user!.id,
        req.body.answers || []
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  public async getLatestAttemptReview(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await quizService.getLatestAttemptReview(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  public async deleteQuiz(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await quizService.deleteQuiz(
        req.params.id as string,
        req.user!.id
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const quizController = new QuizController();
