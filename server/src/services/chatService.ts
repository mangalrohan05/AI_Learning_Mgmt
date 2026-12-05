import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { answerWithContext, answerAsTutor } from '../lib/ai';
import { chatCache } from '../lib/chatCache';
import { MAX_CHAT_QUESTION_LENGTH } from '../config/constants';
import { formatMaterialSourceName, retrieveCourseChunks } from '../lib/rag';

export interface ChatRequestData {
  question: string;
  materialId?: string;
  threadId?: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  mode?: 'strict' | 'tutor';
  persist?: boolean;
}

export interface ChatResponse {
  threadId?: string;
  answer: string;
  sources: {
    materialId?: string;
    materialName: string;
    snippet: string;
  }[];
  cached?: boolean;
}

export class ChatService {
  private async assertCourseAccess(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        enrollments: { where: { userId } },
        materials: {
          select: { id: true, name: true, status: true },
        },
      },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    const isOwner = course.ownerId === userId;
    const isEnrolled = course.enrollments.length > 0;
    if (!isOwner && !isEnrolled) {
      throw new AppError(
        403,
        'Access denied: You must be enrolled or the course owner to chat with course materials'
      );
    }

    return course;
  }

  public async listThreads(courseId: string, userId: string) {
    await this.assertCourseAccess(courseId, userId);

    const threads = await prisma.chatThread.findMany({
      where: { courseId, userId },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      include: {
        _count: { select: { messages: true } },
      },
    });

    return threads.map((t) => ({
      id: t.id,
      courseId: t.courseId,
      materialId: t.materialId,
      title: t.title,
      mode: t.mode === 'tutor' ? 'tutor' : 'strict',
      messageCount: t._count.messages,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
  }

  public async getThread(courseId: string, threadId: string, userId: string) {
    await this.assertCourseAccess(courseId, userId);

    const thread = await prisma.chatThread.findUnique({
      where: { id: threadId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 100,
        },
      },
    });

    if (!thread || thread.courseId !== courseId || thread.userId !== userId) {
      throw new AppError(404, 'Chat thread not found');
    }

    return {
      id: thread.id,
      courseId: thread.courseId,
      materialId: thread.materialId,
      title: thread.title,
      mode: thread.mode === 'tutor' ? 'tutor' : 'strict',
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
      messages: thread.messages.map((m) => ({
        id: m.id,
        question: m.question,
        answer: m.answer,
        mode: m.mode === 'tutor' ? 'tutor' : 'strict',
        sources: Array.isArray(m.sources) ? m.sources : [],
        cached: m.cached,
        createdAt: m.createdAt,
      })),
    };
  }

  public async deleteThread(courseId: string, threadId: string, userId: string) {
    await this.assertCourseAccess(courseId, userId);

    const thread = await prisma.chatThread.findUnique({
      where: { id: threadId },
      select: { id: true, courseId: true, userId: true },
    });

    if (!thread || thread.courseId !== courseId || thread.userId !== userId) {
      throw new AppError(404, 'Chat thread not found');
    }

    await prisma.chatThread.delete({ where: { id: threadId } });
    return { success: true, message: 'Chat thread deleted' };
  }

  /**
   * Unified Hybrid RAG + Ask AI over course materials with persistent thread storage.
   * - mode='strict' (default): answers strictly from course excerpts (1h cache for single-turn)
   * - mode='tutor': step-by-step explanations with examples and [General Knowledge] fallback
   */
  public async chatCourse(
    courseId: string,
    userId: string,
    data: ChatRequestData
  ): Promise<ChatResponse> {
    const mode = data.mode === 'tutor' ? 'tutor' : 'strict';
    const shouldPersist = data.persist !== false;

    // 1. Verify course and membership
    const course = await this.assertCourseAccess(courseId, userId);

    // 2. Validate materialId and check ready materials
    let hasReadyTarget = false;
    if (data.materialId) {
      const targetMaterial = course.materials.find((m) => m.id === data.materialId);
      if (!targetMaterial) {
        throw new AppError(404, 'Specified material not found in this course');
      }
      if (targetMaterial.status !== 'READY') {
        if (mode === 'strict') {
          return {
            answer: `The selected material ("${targetMaterial.name}") is currently ${targetMaterial.status.toLowerCase()} and cannot be queried yet. Please wait until processing finishes.`,
            sources: [],
          };
        }
      } else {
        hasReadyTarget = true;
      }
    } else {
      const readyMaterials = course.materials.filter((m) => m.status === 'READY');
      if (readyMaterials.length === 0) {
        if (mode === 'strict') {
          return {
            answer:
              'There are no ready materials in this course yet. Upload a file or write a note in Materials and wait until it finishes processing.',
            sources: [],
          };
        }
      } else {
        hasReadyTarget = true;
      }
    }

    // 3. Question length guardrail
    const trimmedQuestion = data.question.trim();
    if (!trimmedQuestion) {
      throw new AppError(400, 'Question cannot be empty');
    }
    if (trimmedQuestion.length > MAX_CHAT_QUESTION_LENGTH) {
      throw new AppError(
        400,
        `Question is too long (maximum ${MAX_CHAT_QUESTION_LENGTH} characters)`
      );
    }

    // 4. Resolve or verify persistent thread + load recent persisted turns if present
    let activeThreadId = data.threadId;
    let effectiveHistory = data.history;

    if (activeThreadId) {
      const thread = await prisma.chatThread.findUnique({
        where: { id: activeThreadId },
        include: {
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 4,
          },
        },
      });
      if (!thread || thread.courseId !== courseId || thread.userId !== userId) {
        throw new AppError(404, 'Chat thread not found');
      }
      if (!effectiveHistory && thread.messages.length > 0) {
        effectiveHistory = thread.messages
          .slice()
          .reverse()
          .flatMap((m) => [
            { role: 'user' as const, content: m.question },
            { role: 'assistant' as const, content: m.answer },
          ]);
      }
    }

    const hasHistory = Array.isArray(effectiveHistory) && effectiveHistory.length > 0;
    const canUseCache = mode === 'strict' && !hasHistory;
    if (canUseCache) {
      const cachedHit = chatCache.get(courseId, data.materialId, trimmedQuestion);
      if (cachedHit) {
        const persistedThreadId = shouldPersist
          ? await this.persistMessage(courseId, userId, {
              threadId: activeThreadId,
              materialId: data.materialId,
              mode,
              question: trimmedQuestion,
              answer: cachedHit.answer,
              sources: cachedHit.sources,
              cached: true,
            })
          : activeThreadId;
        return { ...cachedHit, ...(persistedThreadId ? { threadId: persistedThreadId } : {}) };
      }
    }

    // 5. Retrieve top chunks via Hybrid Search (pgvector + tsvector RRF + neighbor windowing)
    const chunks = hasReadyTarget
      ? await retrieveCourseChunks({
          courseId,
          materialId: data.materialId,
          queryText: trimmedQuestion,
          limit: 5,
          expandNeighbors: true,
        })
      : [];

    const mappedChunks = chunks.map((c) => ({
      materialName: formatMaterialSourceName(c.materialName, c.metadata),
      content: c.content,
    }));

    let answer: string;
    if (mode === 'tutor') {
      answer = await answerAsTutor(trimmedQuestion, mappedChunks, effectiveHistory);
    } else {
      if (chunks.length === 0) {
        answer = "I couldn't find anything about that in your uploaded course materials.";
        const persistedThreadId = shouldPersist
          ? await this.persistMessage(courseId, userId, {
              threadId: activeThreadId,
              materialId: data.materialId,
              mode,
              question: trimmedQuestion,
              answer,
              sources: [],
              cached: false,
            })
          : activeThreadId;
        return {
          ...(persistedThreadId ? { threadId: persistedThreadId } : {}),
          answer,
          sources: [],
        };
      }
      answer = await answerWithContext(trimmedQuestion, mappedChunks, effectiveHistory);
    }

    const sources = chunks.map((c) => ({
      materialId: c.materialId,
      materialName: formatMaterialSourceName(c.materialName, c.metadata),
      snippet: c.content.length > 260 ? `${c.content.slice(0, 260)}...` : c.content,
    }));

    if (canUseCache) {
      chatCache.set(courseId, data.materialId, trimmedQuestion, { answer, sources });
    }

    if (shouldPersist) {
      activeThreadId = await this.persistMessage(courseId, userId, {
        threadId: activeThreadId,
        materialId: data.materialId,
        mode,
        question: trimmedQuestion,
        answer,
        sources,
        cached: false,
      });
    }

    return {
      ...(activeThreadId ? { threadId: activeThreadId } : {}),
      answer,
      sources,
      cached: false,
    };
  }

  private async persistMessage(
    courseId: string,
    userId: string,
    input: {
      threadId?: string;
      materialId?: string;
      mode: string;
      question: string;
      answer: string;
      sources: { materialName: string; snippet: string }[];
      cached: boolean;
    }
  ): Promise<string> {
    let threadId = input.threadId;

    if (!threadId) {
      const title =
        input.question.length > 60
          ? `${input.question.slice(0, 57).trim()}...`
          : input.question;
      const thread = await prisma.chatThread.create({
        data: {
          courseId,
          userId,
          materialId: input.materialId || null,
          mode: input.mode,
          title,
        },
      });
      threadId = thread.id;
    } else {
      await prisma.chatThread.update({
        where: { id: threadId },
        data: {
          mode: input.mode,
          materialId: input.materialId || null,
          updatedAt: new Date(),
        },
      });
    }

    await prisma.chatMessage.create({
      data: {
        threadId,
        question: input.question,
        answer: input.answer,
        mode: input.mode,
        sources: input.sources as any,
        cached: input.cached,
      },
    });

    return threadId;
  }
}

export const chatService = new ChatService();
