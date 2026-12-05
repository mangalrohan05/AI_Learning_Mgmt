import {
  CurriculumSourceType,
  LessonUnitStatus,
  TeachingLevel,
} from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { formatMaterialSourceName, retrieveCourseChunks } from '../lib/rag';
import {
  answerLessonDoubt,
  DeepDiveMode,
  generateCurriculumBlueprint,
  generateLessonDeepDive,
  generateRecapAndMicroCheck,
  MicroCheckItem,
  streamLessonContent,
} from '../lib/teachingAi';

export interface CreateBlueprintInput {
  sourceType: CurriculumSourceType;
  topic?: string;
  syllabusText?: string;
  materialIds?: string[];
  level?: TeachingLevel;
}

export interface UpdateTrackUnitInput {
  id?: string;
  moduleTitle: string;
  title: string;
  estimatedMinutes?: number;
  learningObjectives?: string[];
  searchQueries?: string[];
}

interface ChunkQueryResult {
  id: string;
  content: string;
  materialName: string;
  similarity: number;
}

export interface StoredCitation {
  materialId?: string;
  materialName: string;
  snippet: string;
}

export interface StoredDeepDive {
  id: string;
  mode: DeepDiveMode;
  prompt?: string;
  contentMarkdown: string;
  createdAt: string;
}

export class CurriculumService {
  private async assertCourseAccess(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        enrollments: { where: { userId } },
      },
    });

    if (!course) {
      throw new AppError(404, 'Course not found');
    }

    const isOwner = course.ownerId === userId;
    const isEnrolled = course.enrollments.length > 0;

    if (!isOwner && !isEnrolled) {
      throw new AppError(403, 'Access denied: You must be enrolled or the course owner');
    }

    return { course, isOwner };
  }

  private async assertUnitAccess(unitId: string, userId: string) {
    const unit = await prisma.lessonUnit.findUnique({
      where: { id: unitId },
      include: {
        track: {
          include: {
            course: {
              include: {
                enrollments: { where: { userId } },
              },
            },
            units: {
              orderBy: { orderIndex: 'asc' },
              select: {
                id: true,
                orderIndex: true,
                moduleTitle: true,
                title: true,
                subRecap: true,
              },
            },
          },
        },
        progress: {
          where: { studentId: userId },
          take: 1,
        },
      },
    });

    if (!unit) {
      throw new AppError(404, 'Lesson unit not found');
    }

    const isOwner = unit.track.course.ownerId === userId;
    const isEnrolled = unit.track.course.enrollments.length > 0;
    if (!isOwner && !isEnrolled) {
      throw new AppError(403, 'Access denied: You must be enrolled or the course owner');
    }

    return { unit, progress: unit.progress[0] || null, isOwner };
  }

  private async retrieveTargetedChunks(
    courseId: string,
    queryText: string,
    limit = 5
  ): Promise<{ materialId: string; materialName: string; content: string }[]> {
    try {
      const hits = await retrieveCourseChunks({
        courseId,
        queryText,
        limit,
        expandNeighbors: true,
      });
      return hits.map((h) => ({
        materialId: h.materialId,
        materialName: formatMaterialSourceName(h.materialName, h.metadata),
        content: h.content,
      }));
    } catch (err: any) {
      console.warn('[CurriculumService] RAG chunk retrieval skipped:', err?.message || err);
      return [];
    }
  }

  private sanitizeMicroCheck(
    microCheckRaw: unknown,
    progress: { completed: boolean; answers: unknown; microCheckScore: number | null } | null
  ) {
    const items = Array.isArray(microCheckRaw) ? (microCheckRaw as MicroCheckItem[]) : [];
    const savedAnswers = Array.isArray(progress?.answers)
      ? (progress!.answers as number[])
      : [];

    if (progress?.completed) {
      return {
        completed: true,
        score: progress.microCheckScore,
        items: items.map((q, idx) => {
          const selectedAnswer = savedAnswers[idx] ?? -1;
          return {
            index: idx,
            question: q.question,
            options: q.options,
            conceptTag: q.conceptTag,
            selectedAnswer,
            correctAnswer: q.correctAnswer,
            isCorrect: selectedAnswer !== -1 && selectedAnswer === q.correctAnswer,
            explanation: q.explanation,
          };
        }),
      };
    }

    return {
      completed: false,
      score: null,
      items: items.map((q, idx) => ({
        index: idx,
        question: q.question,
        options: q.options,
        conceptTag: q.conceptTag,
      })),
    };
  }

  /**
   * Stage A: Generate and persist an editable CurriculumTrack + LessonUnits.
   */
  public async createBlueprint(
    courseId: string,
    userId: string,
    input: CreateBlueprintInput
  ) {
    const { course } = await this.assertCourseAccess(courseId, userId);
    const level = input.level ?? TeachingLevel.INTERMEDIATE;
    const sourceType = input.sourceType;

    if (sourceType === 'TOPIC' && !input.topic?.trim()) {
      throw new AppError(400, 'Please enter a topic of interest');
    }
    if (sourceType === 'SYLLABUS' && !input.syllabusText?.trim()) {
      throw new AppError(400, 'Please paste or write a syllabus outline');
    }

    // Gather material outlines for MATERIALS or HYBRID (or optional context)
    let materialOutlines: string[] = [];
    if (sourceType === 'MATERIALS' || sourceType === 'HYBRID') {
      const materials = await prisma.material.findMany({
        where: {
          courseId,
          status: 'READY',
          ...(input.materialIds && input.materialIds.length > 0
            ? { id: { in: input.materialIds } }
            : {}),
        },
        include: {
          documentChunks: {
            orderBy: { chunkIndex: 'asc' },
            take: 3,
            select: { content: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      if (sourceType === 'MATERIALS' && materials.length === 0) {
        throw new AppError(
          400,
          'No processed materials found in this course yet. Upload/write materials or choose Topic / Syllabus mode.'
        );
      }

      materialOutlines = materials.map((m) => {
        const snippet = m.summary
          ? m.summary.slice(0, 1200)
          : m.documentChunks.map((c) => c.content.slice(0, 400)).join('\n');
        return `Material "${m.name}":\n${snippet}`;
      });
    }

    if (sourceType === 'HYBRID' && !input.topic?.trim() && !input.syllabusText?.trim() && materialOutlines.length === 0) {
      throw new AppError(400, 'Provide a topic/syllabus or processed materials for Hybrid mode');
    }

    const blueprint = await generateCurriculumBlueprint({
      sourceType,
      courseTitle: course.title,
      level,
      topic: input.topic,
      syllabusText: input.syllabusText,
      materialOutlines,
    });

    // Flatten modules into ordered LessonUnits
    const flatUnits: {
      orderIndex: number;
      moduleTitle: string;
      title: string;
      estimatedMinutes: number;
      learningObjectives: string[];
      searchQueries: string[];
    }[] = [];

    let idx = 0;
    for (const mod of blueprint.modules) {
      for (const lesson of mod.lessons) {
        flatUnits.push({
          orderIndex: idx++,
          moduleTitle: mod.moduleTitle,
          title: lesson.title,
          estimatedMinutes: lesson.estimatedMinutes ?? 15,
          learningObjectives: lesson.learningObjectives,
          searchQueries: lesson.searchQueries,
        });
      }
    }

    const sourceInputText = [input.topic?.trim(), input.syllabusText?.trim()]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 8000);

    const track = await prisma.curriculumTrack.create({
      data: {
        courseId,
        createdById: userId,
        title: blueprint.title.slice(0, 160),
        overview: blueprint.overview,
        sourceType,
        sourceInput: sourceInputText || null,
        level,
        units: {
          create: flatUnits.map((u) => ({
            orderIndex: u.orderIndex,
            moduleTitle: u.moduleTitle,
            title: u.title,
            estimatedMinutes: u.estimatedMinutes,
            learningObjectives: u.learningObjectives,
            searchQueries: u.searchQueries,
            status: LessonUnitStatus.READY_TO_START,
          })),
        },
      },
      include: {
        units: {
          orderBy: { orderIndex: 'asc' },
          select: {
            id: true,
            orderIndex: true,
            moduleTitle: true,
            title: true,
            estimatedMinutes: true,
            learningObjectives: true,
            searchQueries: true,
            status: true,
          },
        },
      },
    });

    return {
      ...track,
      units: track.units.map((u) => ({
        ...u,
        hasContent: false,
        completed: false,
        microCheckScore: null,
      })),
    };
  }

  /**
   * Lists all CurriculumTracks in a course along with this student's unit completion flags.
   */
  public async listTracksForCourse(courseId: string, userId: string) {
    await this.assertCourseAccess(courseId, userId);

    const tracks = await prisma.curriculumTrack.findMany({
      where: { courseId },
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, name: true } },
        units: {
          orderBy: { orderIndex: 'asc' },
          select: {
            id: true,
            orderIndex: true,
            moduleTitle: true,
            title: true,
            estimatedMinutes: true,
            learningObjectives: true,
            searchQueries: true,
            status: true,
            contentMarkdown: true,
            progress: {
              where: { studentId: userId },
              select: { completed: true, microCheckScore: true },
              take: 1,
            },
          },
        },
      },
    });

    return tracks.map((t) => ({
      id: t.id,
      courseId: t.courseId,
      createdById: t.createdById,
      createdBy: t.createdBy,
      title: t.title,
      overview: t.overview,
      sourceType: t.sourceType,
      level: t.level,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      units: t.units.map((u) => ({
        id: u.id,
        orderIndex: u.orderIndex,
        moduleTitle: u.moduleTitle,
        title: u.title,
        estimatedMinutes: u.estimatedMinutes,
        learningObjectives: Array.isArray(u.learningObjectives) ? u.learningObjectives : [],
        searchQueries: Array.isArray(u.searchQueries) ? u.searchQueries : [],
        status: u.status,
        hasContent: Boolean(u.contentMarkdown),
        completed: u.progress[0]?.completed ?? false,
        microCheckScore: u.progress[0]?.microCheckScore ?? null,
      })),
    }));
  }

  /**
   * Edits, reorders, adds, or removes LessonUnits on a track cleanly inside a transaction.
   */
  public async updateTrackUnits(
    courseId: string,
    trackId: string,
    userId: string,
    unitsInput: UpdateTrackUnitInput[]
  ) {
    const { isOwner } = await this.assertCourseAccess(courseId, userId);
    const track = await prisma.curriculumTrack.findUnique({
      where: { id: trackId },
      include: { units: { select: { id: true } } },
    });

    if (!track || track.courseId !== courseId) {
      throw new AppError(404, 'Curriculum track not found');
    }

    if (!isOwner && track.createdById !== userId) {
      throw new AppError(403, 'Access denied: Only the track creator or course owner can edit this outline');
    }

    if (!unitsInput || unitsInput.length === 0) {
      throw new AppError(400, 'Curriculum must contain at least one lesson part');
    }

    const existingIds = new Set(track.units.map((u) => u.id));
    const keptIds = new Set(
      unitsInput.map((u) => u.id).filter((id): id is string => Boolean(id && existingIds.has(id)))
    );
    const toDeleteIds = track.units.filter((u) => !keptIds.has(u.id)).map((u) => u.id);

    await prisma.$transaction(async (tx) => {
      if (toDeleteIds.length > 0) {
        await tx.lessonUnit.deleteMany({
          where: { id: { in: toDeleteIds }, trackId },
        });
      }

      for (let i = 0; i < unitsInput.length; i++) {
        const item = unitsInput[i]!;
        const cleanTitle = item.title.trim();
        const cleanModule = item.moduleTitle.trim() || 'Module 1';
        const objectives =
          item.learningObjectives && item.learningObjectives.length > 0
            ? item.learningObjectives
            : [cleanTitle];
        const queries =
          item.searchQueries && item.searchQueries.length > 0
            ? item.searchQueries
            : [cleanTitle];

        if (item.id && existingIds.has(item.id)) {
          await tx.lessonUnit.update({
            where: { id: item.id },
            data: {
              orderIndex: i,
              moduleTitle: cleanModule,
              title: cleanTitle,
              estimatedMinutes: item.estimatedMinutes ?? 15,
              learningObjectives: objectives,
              searchQueries: queries,
            },
          });
        } else {
          await tx.lessonUnit.create({
            data: {
              trackId,
              orderIndex: i,
              moduleTitle: cleanModule,
              title: cleanTitle,
              estimatedMinutes: item.estimatedMinutes ?? 15,
              learningObjectives: objectives,
              searchQueries: queries,
              status: LessonUnitStatus.READY_TO_START,
            },
          });
        }
      }
    });

    const tracks = await this.listTracksForCourse(courseId, userId);
    return tracks.find((t) => t.id === trackId) || null;
  }

  public async deleteTrack(courseId: string, trackId: string, userId: string) {
    const { isOwner } = await this.assertCourseAccess(courseId, userId);
    const track = await prisma.curriculumTrack.findUnique({
      where: { id: trackId },
      select: { id: true, courseId: true, createdById: true },
    });

    if (!track || track.courseId !== courseId) {
      throw new AppError(404, 'Curriculum track not found');
    }

    if (!isOwner && track.createdById !== userId) {
      throw new AppError(403, 'Access denied: Only the track creator or course owner can delete this track');
    }

    await prisma.curriculumTrack.delete({ where: { id: trackId } });
    return { success: true, message: 'Curriculum track deleted' };
  }

  /**
   * Fetches full details for a single LessonUnit without triggering AI generation.
   */
  public async getLessonUnit(unitId: string, userId: string) {
    const { unit, progress } = await this.assertUnitAccess(unitId, userId);
    const siblingUnits = unit.track.units;
    const pos = siblingUnits.findIndex((u) => u.id === unit.id);
    const prevUnitId = pos > 0 ? siblingUnits[pos - 1]!.id : null;
    const nextUnitId = pos >= 0 && pos < siblingUnits.length - 1 ? siblingUnits[pos + 1]!.id : null;

    const citations = Array.isArray(unit.citations) ? (unit.citations as unknown as StoredCitation[]) : [];
    const deepDives = Array.isArray(unit.deepDives) ? (unit.deepDives as unknown as StoredDeepDive[]) : [];

    return {
      id: unit.id,
      trackId: unit.trackId,
      orderIndex: unit.orderIndex,
      moduleTitle: unit.moduleTitle,
      title: unit.title,
      estimatedMinutes: unit.estimatedMinutes,
      learningObjectives: Array.isArray(unit.learningObjectives) ? unit.learningObjectives : [],
      status: unit.status,
      contentMarkdown: unit.contentMarkdown,
      citations,
      grounded: citations.length > 0,
      deepDives,
      microCheck: this.sanitizeMicroCheck(unit.microCheck, progress),
      prevUnitId,
      nextUnitId,
    };
  }

  /**
   * Stage B (SSE): Streams a LessonUnit with O(1) rolling state & targeted RAG citations.
   */
  public async streamLessonUnit(
    unitId: string,
    userId: string,
    options: {
      force?: boolean;
      signal?: AbortSignal;
      sendEvent: (event: string, data: unknown) => void;
    }
  ) {
    const { unit, progress } = await this.assertUnitAccess(unitId, userId);
    const courseId = unit.track.courseId;

    // 1. Return cached lesson seamlessly if already generated and not forcing regenerate
    if (unit.status === LessonUnitStatus.GENERATED && unit.contentMarkdown && !options.force) {
      await prisma.lessonProgress.upsert({
        where: { lessonUnitId_studentId: { lessonUnitId: unitId, studentId: userId } },
        update: { lastAccessedAt: new Date() },
        create: { lessonUnitId: unitId, studentId: userId, completed: false },
      });

      const citations = Array.isArray(unit.citations)
        ? (unit.citations as unknown as StoredCitation[])
        : [];
      options.sendEvent('citations', {
        grounded: citations.length > 0,
        sources: citations,
      });
      options.sendEvent('chunk', { text: unit.contentMarkdown });
      options.sendEvent('microCheck', this.sanitizeMicroCheck(unit.microCheck, progress));
      options.sendEvent('done', { cached: true, unitId });
      return;
    }

    await prisma.lessonUnit.update({
      where: { id: unitId },
      data: { status: LessonUnitStatus.GENERATING },
    });

    try {
      // 2. Retrieve targeted course material snippets using 1 combined semantic query
      options.sendEvent('status', { message: 'Searching course materials...' });
      const searchQueries = Array.isArray(unit.searchQueries)
        ? (unit.searchQueries as string[])
        : [];
      const queryText = [unit.title, ...searchQueries].filter(Boolean).join(': ');
      const courseContexts = await this.retrieveTargetedChunks(courseId, queryText, 5);

      const citations: StoredCitation[] = courseContexts.map((c) => ({
        materialId: c.materialId,
        materialName: c.materialName,
        snippet: c.content.length > 260 ? `${c.content.slice(0, 260)}...` : c.content,
      }));
      options.sendEvent('citations', {
        grounded: citations.length > 0,
        sources: citations,
      });

      // 3. Collect bounded prior state (O(1) input regardless of course length)
      const priorUnits = unit.track.units.filter(
        (u) => u.orderIndex < unit.orderIndex && u.subRecap
      );
      const boundedPrior =
        priorUnits.length <= 6
          ? priorUnits
          : [...priorUnits.slice(0, 2), ...priorUnits.slice(-4)];

      const priorRecaps = boundedPrior.map((p) => ({
        title: p.title,
        recap: p.subRecap!,
      }));

      // Collect weak concepts detected from this learner's prior parts
      const priorProgress = await prisma.lessonProgress.findMany({
        where: {
          studentId: userId,
          lessonUnit: { trackId: unit.trackId, orderIndex: { lt: unit.orderIndex } },
        },
        select: { weakConcepts: true },
      });
      const weakAreas: string[] = [];
      for (const p of priorProgress) {
        if (Array.isArray(p.weakConcepts)) {
          for (const tag of p.weakConcepts) {
            if (typeof tag === 'string' && !weakAreas.includes(tag)) {
              weakAreas.push(tag);
            }
          }
        }
      }

      // 4. Stream teaching content live
      options.sendEvent('status', { message: `Teaching "${unit.title}"...` });
      const outlineTitles = unit.track.units.map((u) => u.title);
      const objectives = Array.isArray(unit.learningObjectives)
        ? (unit.learningObjectives as string[])
        : [unit.title];

      const contentMarkdown = await streamLessonContent({
        trackTitle: unit.track.title,
        level: unit.track.level,
        outlineTitles,
        unit: {
          orderIndex: unit.orderIndex,
          moduleTitle: unit.moduleTitle,
          title: unit.title,
          learningObjectives: objectives,
        },
        priorRecaps,
        weakAreas,
        courseContexts,
        onChunk: (delta) => options.sendEvent('chunk', { text: delta }),
        signal: options.signal,
      });

      if (options.signal?.aborted || !contentMarkdown) {
        await prisma.lessonUnit.update({
          where: { id: unitId },
          data: { status: LessonUnitStatus.READY_TO_START },
        });
        return;
      }

      // 5. Generate compact recap state + 2 diagnostic Quick Check questions
      options.sendEvent('status', { message: 'Preparing quick check questions...' });
      let subRecap = `Covered core ideas of "${unit.title}".`;
      let microCheck: MicroCheckItem[] = [];

      try {
        const checkData = await generateRecapAndMicroCheck({
          unitTitle: unit.title,
          learningObjectives: objectives,
          lessonMarkdown: contentMarkdown,
        });
        subRecap = checkData.subRecap;
        microCheck = checkData.microCheck;
      } catch (recapErr: any) {
        console.warn('[CurriculumService] Quick-check generation failed cleanly:', recapErr?.message);
      }

      await prisma.lessonUnit.update({
        where: { id: unitId },
        data: {
          status: LessonUnitStatus.GENERATED,
          contentMarkdown,
          subRecap,
          microCheck: microCheck as any,
          citations: citations as any,
          ...(options.force ? { deepDives: [] } : {}),
        },
      });

      await prisma.lessonProgress.upsert({
        where: { lessonUnitId_studentId: { lessonUnitId: unitId, studentId: userId } },
        update: {
          lastAccessedAt: new Date(),
          ...(options.force ? { completed: false, answers: [], microCheckScore: null, weakConcepts: [] } : {}),
        },
        create: { lessonUnitId: unitId, studentId: userId, completed: false },
      });

      const refreshedProgress = options.force ? null : progress;
      options.sendEvent('microCheck', this.sanitizeMicroCheck(microCheck, refreshedProgress));
      options.sendEvent('done', { cached: false, unitId });
    } catch (err: any) {
      await prisma.lessonUnit
        .update({
          where: { id: unitId },
          data: {
            status: unit.contentMarkdown ? LessonUnitStatus.GENERATED : LessonUnitStatus.FAILED,
          },
        })
        .catch(() => {});
      throw err;
    }
  }

  /**
   * Focused sub-branch: Go Deeper / Simplify / New Example / Custom prompt.
   */
  public async addDeepDive(
    unitId: string,
    userId: string,
    input: { mode: DeepDiveMode; customPrompt?: string }
  ) {
    const { unit } = await this.assertUnitAccess(unitId, userId);

    if (!unit.contentMarkdown) {
      throw new AppError(400, 'Please open/stream this lesson part before requesting a deeper dive');
    }
    if (input.mode === 'custom' && !input.customPrompt?.trim()) {
      throw new AppError(400, 'Please enter a prompt for your custom request');
    }

    const searchQueries = Array.isArray(unit.searchQueries) ? (unit.searchQueries as string[]) : [];
    const queryText = [unit.title, input.customPrompt, ...searchQueries]
      .filter(Boolean)
      .join(': ');
    const courseContexts = await this.retrieveTargetedChunks(unit.track.courseId, queryText, 3);

    const contentMarkdown = await generateLessonDeepDive({
      mode: input.mode,
      unitTitle: unit.title,
      lessonMarkdown: unit.contentMarkdown,
      customPrompt: input.customPrompt,
      courseContexts,
    });

    const existing = Array.isArray(unit.deepDives)
      ? (unit.deepDives as unknown as StoredDeepDive[])
      : [];

    const entry: StoredDeepDive = {
      id: `dd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode: input.mode,
      prompt: input.customPrompt?.trim() || undefined,
      contentMarkdown,
      createdAt: new Date().toISOString(),
    };

    const updatedDeepDives = [...existing, entry].slice(-8);
    await prisma.lessonUnit.update({
      where: { id: unitId },
      data: { deepDives: updatedDeepDives as any },
    });

    return { deepDive: entry, deepDives: updatedDeepDives };
  }

  /**
   * Stage C: Grades microCheck (if answered), marks part completed, and carries state forward.
   */
  public async completeUnit(unitId: string, userId: string, answers?: number[]) {
    const { unit } = await this.assertUnitAccess(unitId, userId);

    const questions = Array.isArray(unit.microCheck)
      ? (unit.microCheck as unknown as MicroCheckItem[])
      : [];

    let microCheckScore: number | null = null;
    const weakConcepts: string[] = [];
    const results: {
      questionIndex: number;
      question: string;
      options: string[];
      selectedAnswer: number;
      correctAnswer: number;
      isCorrect: boolean;
      explanation: string;
      conceptTag: string;
    }[] = [];

    if (questions.length > 0 && Array.isArray(answers) && answers.length > 0) {
      if (answers.length !== questions.length) {
        throw new AppError(400, `Expected ${questions.length} answers for quick check`);
      }

      let correctCount = 0;
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i]!;
        const ans = answers[i]!;
        if (typeof ans !== 'number' || (ans !== -1 && (ans < 0 || ans >= q.options.length))) {
          throw new AppError(400, `Invalid answer index at question ${i + 1}`);
        }
        const isCorrect = ans !== -1 && ans === q.correctAnswer;
        if (isCorrect) {
          correctCount++;
        } else if (q.conceptTag && !weakConcepts.includes(q.conceptTag)) {
          weakConcepts.push(q.conceptTag);
        }
        results.push({
          questionIndex: i,
          question: q.question,
          options: q.options,
          selectedAnswer: ans,
          correctAnswer: q.correctAnswer,
          isCorrect,
          explanation: q.explanation,
          conceptTag: q.conceptTag,
        });
      }

      microCheckScore = Math.round((correctCount / questions.length) * 100);
    }

    await prisma.lessonProgress.upsert({
      where: { lessonUnitId_studentId: { lessonUnitId: unitId, studentId: userId } },
      update: {
        completed: true,
        microCheckScore,
        answers: answers ?? [],
        weakConcepts,
        lastAccessedAt: new Date(),
      },
      create: {
        lessonUnitId: unitId,
        studentId: userId,
        completed: true,
        microCheckScore,
        answers: answers ?? [],
        weakConcepts,
      },
    });

    // Update rolling track state cleanly
    const completedRecaps = unit.track.units
      .filter((u) => u.orderIndex <= unit.orderIndex && u.subRecap)
      .slice(-6)
      .map((u) => `${u.title}: ${u.subRecap}`);

    await prisma.curriculumTrack.update({
      where: { id: unit.trackId },
      data: {
        rollingState: {
          coveredConcepts: completedRecaps,
          weakAreas: weakConcepts,
        } as any,
      },
    });

    const siblingUnits = unit.track.units;
    const pos = siblingUnits.findIndex((u) => u.id === unitId);
    const nextUnitId =
      pos >= 0 && pos < siblingUnits.length - 1 ? siblingUnits[pos + 1]!.id : null;

    return {
      completed: true,
      microCheckScore,
      weakConcepts,
      results,
      nextUnitId,
    };
  }

  /**
   * Inline Doubt Resolver scoped strictly to this LessonUnit + course materials.
   */
  public async askDoubt(
    unitId: string,
    userId: string,
    input: { question: string; history?: { role: 'user' | 'assistant'; content: string }[] }
  ) {
    const { unit } = await this.assertUnitAccess(unitId, userId);
    const trimmed = input.question.trim();
    if (!trimmed) {
      throw new AppError(400, 'Question cannot be empty');
    }

    const courseContexts = await this.retrieveTargetedChunks(
      unit.track.courseId,
      `${unit.title}: ${trimmed}`,
      4
    );

    const objectives = Array.isArray(unit.learningObjectives)
      ? (unit.learningObjectives as string[])
      : [unit.title];

    const answer = await answerLessonDoubt({
      unitTitle: unit.title,
      learningObjectives: objectives,
      lessonMarkdown: unit.contentMarkdown || '',
      question: trimmed,
      courseContexts,
      history: input.history,
    });

    const sources: StoredCitation[] = courseContexts.map((c) => ({
      materialId: c.materialId,
      materialName: c.materialName,
      snippet: c.content.length > 250 ? `${c.content.slice(0, 250)}...` : c.content,
    }));

    return { answer, sources };
  }
}

export const curriculumService = new CurriculumService();
