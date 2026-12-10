import fs from 'fs/promises';
import path from 'path';
import mammoth from 'mammoth';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import {
  AssignmentFeedback,
  evaluateAssignmentText,
  generateAssignmentTask,
} from '../lib/ai';
import { formatMaterialSourceName, retrieveCourseChunks } from '../lib/rag';
import { extractPdfText } from './processingService';
import { env } from '../config/env';
import type { ParsedListQuery } from '../lib/pagination';

export interface EvaluateAssignmentInput {
  title?: string;
  text?: string;
  file?: Express.Multer.File;
}

export interface GenerateAssignmentInput {
  topic?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  assignmentType?: 'analytical' | 'problem_solving' | 'case_study' | 'short_answer';
}

export interface AssignmentRubricData {
  difficulty?: string;
  assignmentType?: string;
  estimatedMinutes?: number;
  focusTopics?: string[];
  criteria?: string[];
  sampleLengthHint?: string;
}

function serializeAssignment(a: {
  id: string;
  courseId: string;
  studentId: string;
  title: string;
  prompt: string | null;
  rubric: unknown;
  status: string;
  content: string;
  aiFeedback: string | null;
  score: number | null;
  submittedAt: Date | null;
  createdAt: Date;
}) {
  let feedback: AssignmentFeedback | null = null;
  if (a.aiFeedback) {
    try {
      feedback = JSON.parse(a.aiFeedback);
    } catch {
      // fallback cleanly
    }
  }

  return {
    id: a.id,
    courseId: a.courseId,
    studentId: a.studentId,
    title: a.title,
    prompt: a.prompt,
    rubric: (a.rubric as AssignmentRubricData | null) || null,
    status: a.status,
    content: a.content,
    score: a.score,
    feedback,
    submittedAt: a.submittedAt,
    createdAt: a.createdAt,
  };
}

export class AssignmentService {
  private async assertCourseAccess(courseId: string, userId: string) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        enrollments: { where: { userId } },
        materials: {
          where: { status: 'READY' },
          select: { name: true, summary: true },
          take: 6,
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
        'Access denied: Must be enrolled or course owner to access course assignments'
      );
    }

    return course;
  }

  private async extractSubmissionText(
    input: { text?: string; file?: Express.Multer.File },
    fallbackTitle: string
  ): Promise<{ cleanedText: string; inferredTitle: string }> {
    let submissionText = '';
    let inferredTitle = fallbackTitle;

    if (input.file) {
      const docLimit = env.MAX_FILE_SIZE_MB * 1024 * 1024;
      if (input.file.size > docLimit) {
        throw new AppError(
          400,
          `Document exceeds the ${env.MAX_FILE_SIZE_MB}MB size limit.`
        );
      }

      inferredTitle = fallbackTitle || input.file.originalname;
      const ext = path.extname(input.file.originalname).toLowerCase();

      const buffer =
        input.file.buffer ||
        (input.file.path ? await fs.readFile(input.file.path) : null);

      if (!buffer) {
        throw new AppError(400, 'Uploaded assignment file could not be read');
      }

      if (ext === '.pdf' || input.file.mimetype === 'application/pdf') {
        submissionText = await extractPdfText(buffer);
      } else if (
        ext === '.docx' ||
        ext === '.doc' ||
        input.file.mimetype ===
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        input.file.mimetype === 'application/msword'
      ) {
        const docxResult = await mammoth.extractRawText({ buffer });
        submissionText = docxResult.value || '';
      } else if (ext === '.txt' || input.file.mimetype.startsWith('text/')) {
        submissionText = buffer.toString('utf-8');
      } else {
        throw new AppError(400, 'Unsupported file type. Allowed: PDF, DOCX, TXT');
      }
    } else if (input.text) {
      submissionText = input.text.trim();
    } else {
      throw new AppError(
        400,
        'Please write your submission response or attach a document'
      );
    }

    const cleanedText = submissionText.replace(/\x00/g, '').trim();
    if (!cleanedText) {
      throw new AppError(
        400,
        'Assignment submission is empty or contains no readable text'
      );
    }

    return { cleanedText, inferredTitle };
  }

  private async buildCourseContext(
    courseId: string,
    courseTitle: string,
    courseDescription: string | null,
    materials: { name: string; summary: string | null }[],
    queryText: string
  ): Promise<string> {
    const ragHits = await retrieveCourseChunks({
      courseId,
      queryText: queryText.slice(0, 1200),
      limit: 5,
      expandNeighbors: true,
    }).catch(() => []);

    const ragPassages = ragHits
      .map(
        (h, idx) =>
          `[Course Excerpt ${idx + 1} - ${formatMaterialSourceName(h.materialName, h.metadata)}]:\n${h.content}`
      )
      .join('\n\n---\n\n');

    const materialSummaries = materials
      .map((m) => `${m.name}: ${m.summary?.slice(0, 400) || ''}`)
      .join('\n');

    return `Course: ${courseTitle}\nDescription: ${courseDescription || ''}\n${
      ragPassages
        ? `Relevant Course Material Passages:\n${ragPassages}`
        : `Course Topic Summaries:\n${materialSummaries || 'General course syllabus'}`
    }`;
  }

  /**
   * Automatically generates a course-grounded assignment prompt and rubric for the student.
   */
  public async generateAssignment(
    courseId: string,
    userId: string,
    input: GenerateAssignmentInput
  ) {
    const course = await this.assertCourseAccess(courseId, userId);

    const queryFocus =
      input.topic?.trim() ||
      course.materials.map((m) => m.name).join(' ') ||
      course.title;
    const courseContext = await this.buildCourseContext(
      courseId,
      course.title,
      course.description,
      course.materials,
      queryFocus
    );

    // Pull recent weak topics so new assignments reinforce problem areas
    const recentProgress = await prisma.lessonProgress.findMany({
      where: {
        studentId: userId,
        lessonUnit: { track: { courseId } },
      },
      select: { weakConcepts: true },
      take: 4,
    });
    const weakTopics = recentProgress
      .flatMap((p) => (Array.isArray(p.weakConcepts) ? (p.weakConcepts as string[]) : []))
      .slice(0, 5);

    const generated = await generateAssignmentTask({
      courseTitle: course.title,
      courseDescription: course.description || undefined,
      courseContext,
      topic: input.topic?.trim() || undefined,
      difficulty: input.difficulty || 'medium',
      assignmentType: input.assignmentType || 'analytical',
      weakTopics,
    });

    const created = await prisma.assignment.create({
      data: {
        courseId,
        studentId: userId,
        title: generated.title,
        prompt: generated.prompt,
        rubric: generated.rubric as any,
        status: 'ASSIGNED',
        content: '',
      },
    });

    return serializeAssignment(created);
  }

  /**
   * Grades a student's submission against an auto-generated assignment prompt + strict rubric.
   */
  public async submitAssignedWork(
    courseId: string,
    assignmentId: string,
    userId: string,
    input: { text?: string; file?: Express.Multer.File }
  ) {
    try {
      const course = await this.assertCourseAccess(courseId, userId);

      const assignment = await prisma.assignment.findUnique({
        where: { id: assignmentId },
      });

      if (!assignment || assignment.courseId !== courseId || assignment.studentId !== userId) {
        throw new AppError(404, 'Assignment not found for this student');
      }

      const { cleanedText } = await this.extractSubmissionText(input, assignment.title);

      const courseContext = await this.buildCourseContext(
        courseId,
        course.title,
        course.description,
        course.materials,
        `${assignment.title}\n${assignment.prompt || ''}\n${cleanedText.slice(0, 800)}`
      );

      const rubricObj = assignment.rubric as AssignmentRubricData | null;
      const feedback = await evaluateAssignmentText(
        cleanedText,
        courseContext,
        assignment.prompt,
        rubricObj?.criteria
      );

      const updated = await prisma.assignment.update({
        where: { id: assignment.id },
        data: {
          content: cleanedText.slice(0, 50000),
          score: feedback.score,
          aiFeedback: JSON.stringify(feedback),
          status: 'GRADED',
          submittedAt: new Date(),
        },
      });

      return serializeAssignment(updated);
    } finally {
      if (input.file?.path) {
        await fs.unlink(input.file.path).catch(() => {});
      }
    }
  }

  /**
   * Direct submission + strict grading (preserved for direct draft evaluation compatibility)
   */
  public async evaluateAssignment(
    courseId: string,
    userId: string,
    input: EvaluateAssignmentInput
  ) {
    try {
      const course = await this.assertCourseAccess(courseId, userId);

      const { cleanedText, inferredTitle } = await this.extractSubmissionText(
        input,
        input.title?.trim() || 'Submitted Assignment'
      );

      const courseContext = await this.buildCourseContext(
        courseId,
        course.title,
        course.description,
        course.materials,
        `${inferredTitle}\n${cleanedText.slice(0, 1200)}`
      );

      const feedback = await evaluateAssignmentText(cleanedText, courseContext);

      const assignment = await prisma.assignment.create({
        data: {
          courseId,
          studentId: userId,
          title: inferredTitle,
          status: 'GRADED',
          content: cleanedText.slice(0, 50000),
          score: feedback.score,
          aiFeedback: JSON.stringify(feedback),
          submittedAt: new Date(),
        },
      });

      return serializeAssignment(assignment);
    } finally {
      if (input.file?.path) {
        await fs.unlink(input.file.path).catch(() => {});
      }
    }
  }

  /**
   * Lists assignments for a student in a course, cloning course starter assignments
   * for newly enrolled learners/guests if they have none yet.
   */
  public async listAssignmentsPage(
    courseId: string,
    userId: string,
    query?: ParsedListQuery
  ) {
    const course = await this.assertCourseAccess(courseId, userId);

    const baseWhere: Prisma.AssignmentWhereInput = {
      courseId,
      studentId: userId,
    };

    if (!query?.search) {
      const studentCount = await prisma.assignment.count({ where: baseWhere });
      if (studentCount === 0 && course.ownerId !== userId) {
        const templates = await prisma.assignment.findMany({
          where: {
            courseId,
            studentId: course.ownerId,
            prompt: { not: null },
          },
          orderBy: { createdAt: 'asc' },
          take: 4,
        });

        if (templates.length > 0) {
          await prisma.assignment.createMany({
            data: templates.map((tpl) => ({
              courseId,
              studentId: userId,
              title: tpl.title,
              prompt: tpl.prompt,
              rubric: tpl.rubric as any,
              status: 'ASSIGNED',
              content: '',
            })),
          });
        }
      }
    }

    const where: Prisma.AssignmentWhereInput = {
      ...baseWhere,
      ...(query?.search
        ? { title: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const [assignments, total] = await Promise.all([
      prisma.assignment.findMany({
        where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        ...(query?.paginated ? { skip: query.skip, take: query.limit } : {}),
      }),
      prisma.assignment.count({ where }),
    ]);

    return { items: assignments.map(serializeAssignment), total };
  }

  public async listAssignments(courseId: string, userId: string) {
    const { items } = await this.listAssignmentsPage(courseId, userId);
    return items;
  }

  /**
   * Deletes an assignment entry (submitter or course owner only)
   */
  public async deleteAssignment(
    courseId: string,
    assignmentId: string,
    userId: string
  ) {
    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        course: { select: { ownerId: true } },
      },
    });

    if (!assignment || assignment.courseId !== courseId) {
      throw new AppError(404, 'Assignment not found');
    }

    if (
      assignment.studentId !== userId &&
      assignment.course.ownerId !== userId
    ) {
      throw new AppError(
        403,
        'Access denied: Cannot delete another student assignment'
      );
    }

    await prisma.assignment.delete({ where: { id: assignmentId } });
    return { success: true, message: 'Assignment deleted' };
  }
}

export const assignmentService = new AssignmentService();
