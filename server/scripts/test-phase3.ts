import { Server } from 'http';
import { AddressInfo } from 'net';
import { app } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { quizService } from '../src/services/quizService';
import { progressService } from '../src/services/progressService';
import { processingService } from '../src/services/processingService';
import { jobQueue } from '../src/services/jobQueue';
import { retrieveCourseChunks } from '../src/lib/rag';

async function main() {
  console.log('🧪 Starting Phase 3 Automated Verification Suite...\n');

  // Find seed course & user
  const course = await prisma.course.findFirst({
    where: { id: 'seed_course_ml_01' },
    include: { owner: true },
  });

  if (!course) {
    throw new Error('Seed course "seed_course_ml_01" not found. Run "npm run seed" first.');
  }

  const userId = course.ownerId;
  const userClerkId = course.owner.clerkId;
  let tempMaterialId: string | null = null;
  let extraNoteId: string | null = null;
  let extraNotePath: string | null = null;
  let testQuizId: string | null = null;
  let extraQuizId: string | null = null;
  let asyncQuizId: string | null = null;
  let testTrackId: string | null = null;
  const testThreadIds: string[] = [];
  let createdStudyPlanId: string | null = null;
  let createdAssignmentId: string | null = null;
  let httpServer: Server | null = null;

  try {
    // Purge any leftover temporary material or assignment from an interrupted run
    await prisma.material.deleteMany({
      where: { storagePath: 'uploads/temp_phase3_ml_guide.txt' },
    }).catch(() => {});
    await prisma.assignment.deleteMany({
      where: { courseId: course.id, title: 'Gradient Descent Reflection' },
    }).catch(() => {});

    // Create a temporary material with sample chunks for self-contained testing
    const tempMaterial = await prisma.material.create({
      data: {
        courseId: course.id,
        uploaderId: userId,
        name: 'Machine Learning Fundamentals.txt',
        type: 'TXT',
        status: 'READY',
        storagePath: 'uploads/temp_phase3_ml_guide.txt',
        mimeType: 'text/plain',
        size: 1024,
      },
    });
    tempMaterialId = tempMaterial.id;

    await prisma.documentChunk.createMany({
      data: [
        {
          materialId: tempMaterial.id,
          chunkIndex: 0,
          content: 'Supervised learning algorithms build a mathematical model of a set of data that contains both the inputs and the desired outputs. Common algorithms include linear regression, logistic regression, decision trees, and support vector machines.',
        },
        {
          materialId: tempMaterial.id,
          chunkIndex: 1,
          content: 'Unsupervised learning algorithms take a set of data that contains only inputs, and find structure in the data, like grouping or clustering of data points. Examples include K-Means clustering and Principal Component Analysis.',
        },
        {
          materialId: tempMaterial.id,
          chunkIndex: 2,
          content: 'Gradient descent is an optimization algorithm used to minimize cost functions in machine learning models. Learning rate is a hyperparameter that controls how much to change the model in response to the estimated error each time the model weights are updated.',
        },
      ],
    });

    // Start local Express server for real HTTP route testing
    httpServer = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = (httpServer.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    console.log(`📡 Local test server listening on ${baseUrl}`);

    // 1. Test Quiz Generation from Course Materials (Gemini Structured Output)
    console.log('\n[Test 1] Generating 3-question MCQ quiz from course materials via Gemini...');
    const generatedQuiz = await quizService.generateQuiz(course.id, userId, {
      numQuestions: 3,
    });
    testQuizId = generatedQuiz.id;

    console.log(`  ✅ Quiz created: "${generatedQuiz.title}" (ID: ${generatedQuiz.id})`);
    console.log(`  ✅ Total questions generated: ${generatedQuiz.totalQuestions}`);
    if (generatedQuiz.totalQuestions !== 3) {
      throw new Error(`Expected 3 questions, got ${generatedQuiz.totalQuestions}`);
    }

    // 2. Test Fetching Quiz for Student (Must NOT leak correct answers)
    console.log('\n[Test 2] Fetching quiz for taking (verifying answer stripping)...');
    const takingQuiz = await quizService.getQuizForTaking(generatedQuiz.id, userId);

    console.log(`  ✅ Retrieved ${takingQuiz.questions.length} questions for taking`);
    const leakedAnswer = (takingQuiz.questions[0] as any).correctAnswer;
    const leakedExplanation = (takingQuiz.questions[0] as any).explanation;
    if (leakedAnswer !== undefined || leakedExplanation !== undefined) {
      throw new Error('SECURITY VIOLATION: Quiz taking endpoint leaked correct answers or explanations!');
    }
    console.log('  ✅ Verified: correctAnswer and explanation are stripped from student view');

    // 3. Test Quiz Attempt Submission over Real HTTP Route
    console.log('\n[Test 3] Testing Quiz Submission over real HTTP route...');

    const quizInDb = await prisma.quiz.findUniqueOrThrow({
      where: { id: generatedQuiz.id },
    });
    const dbQuestions = (quizInDb.questions as unknown as { correctAnswer: number; options: string[] }[]) || [];
    const correctAnswers = dbQuestions.map((q) => q.correctAnswer);
    const wrongAnswers = dbQuestions.map((q) => (q.correctAnswer + 1) % q.options.length);
    const unansweredPayload = [-1, correctAnswers[1] ?? 0, -1];
    const invalidPayload = [-2, 0, 0];

    // 3a. Real HTTP: Payload with out-of-range negative number (-2) -> 400 Validation Error
    console.log('  [3a] Submitting payload with invalid index -2 (expecting HTTP 400)...');
    const res400 = await fetch(`${baseUrl}/api/quizzes/${generatedQuiz.id}/attempt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ answers: invalidPayload }),
    });
    const body400 = (await res400.json()) as any;
    if (res400.status !== 400) {
      throw new Error(`Expected HTTP 400 for payload with -2, got ${res400.status}: ${JSON.stringify(body400)}`);
    }
    if (!body400.error?.includes('Validation failed') || !body400.details?.answers) {
      throw new Error(`Expected validation error details for answers, got: ${JSON.stringify(body400)}`);
    }
    console.log(`  ✅ Verified HTTP 400 on -2 payload: "${body400.error}" -> ${JSON.stringify(body400.details)}`);

    // 3b. Real HTTP: Payload with -1 (Unanswered Questions Allowed) -> 201 Success
    console.log('  [3b] Submitting payload with -1 for unanswered questions (expecting HTTP 201)...');
    const resUnanswered = await fetch(`${baseUrl}/api/quizzes/${generatedQuiz.id}/attempt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ answers: unansweredPayload }),
    });
    const bodyUnanswered = (await resUnanswered.json()) as any;
    if (resUnanswered.status !== 201) {
      throw new Error(`Expected HTTP 201 for payload with unanswered questions (-1), got ${resUnanswered.status}: ${JSON.stringify(bodyUnanswered)}`);
    }
    console.log(`  ✅ Verified HTTP 201 on payload with unanswered (-1): score=${bodyUnanswered.score}%, correct=${bodyUnanswered.correctCount}/${bodyUnanswered.totalQuestions}`);

    // 3c. Real HTTP: All-correct answers -> 100% Score
    console.log('  [3c] Submitting all-correct answers (expecting 100% score)...');
    const res100 = await fetch(`${baseUrl}/api/quizzes/${generatedQuiz.id}/attempt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ answers: correctAnswers }),
    });
    const body100 = (await res100.json()) as any;
    if (res100.status !== 201) {
      throw new Error(`Expected HTTP 201 for all-correct answers, got ${res100.status}: ${JSON.stringify(body100)}`);
    }
    if (body100.score !== 100 || body100.correctCount !== dbQuestions.length) {
      throw new Error(`Expected 100% score, got ${body100.score}% (${body100.correctCount}/${dbQuestions.length})`);
    }
    console.log(`  ✅ Verified HTTP 201 on all-correct answers: score=${body100.score}%, correct=${body100.correctCount}/${body100.totalQuestions}`);

    // 3d. Real HTTP: All-wrong answers -> 0% Score
    console.log('  [3d] Submitting all-wrong answers (expecting 0% score)...');
    const res0 = await fetch(`${baseUrl}/api/quizzes/${generatedQuiz.id}/attempt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ answers: wrongAnswers }),
    });
    const body0 = (await res0.json()) as any;
    if (res0.status !== 201) {
      throw new Error(`Expected HTTP 201 for all-wrong answers, got ${res0.status}: ${JSON.stringify(body0)}`);
    }
    if (body0.score !== 0 || body0.correctCount !== 0) {
      throw new Error(`Expected 0% score, got ${body0.score}% (${body0.correctCount}/${body0.totalQuestions})`);
    }
    console.log(`  ✅ Verified HTTP 201 on all-wrong answers: score=${body0.score}%, correct=${body0.correctCount}/${body0.totalQuestions}`);

    // 3e. Real HTTP: Incomplete answers length -> 400 Validation Error
    console.log('  [3e] Submitting incomplete answers array (expecting HTTP 400)...');
    const resIncomplete = await fetch(`${baseUrl}/api/quizzes/${generatedQuiz.id}/attempt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ answers: [0] }), // 1 answer for 3 questions
    });
    const bodyIncomplete = (await resIncomplete.json()) as any;
    if (resIncomplete.status !== 400) {
      throw new Error(`Expected HTTP 400 for incomplete answers, got ${resIncomplete.status}`);
    }
    console.log(`  ✅ Verified HTTP 400 on incomplete answers: "${bodyIncomplete.error}" -> ${JSON.stringify(bodyIncomplete.details)}`);

    // 4. Test Progress Tracking Analytics Endpoint
    console.log('\n[Test 4] Testing progress tracking analytics logic...');
    const progress = await progressService.getUserProgress(userId);

    console.log('  ✅ Progress Counts:', JSON.stringify(progress.counts));
    console.log(`  ✅ Average Quiz Score: ${progress.averageQuizScore}%`);
    console.log(`  ✅ Recent Quiz Scores count: ${progress.recentScores.length}`);
    console.log(`  ✅ Per-Course Completion entries: ${progress.courseProgress.length}`);

    if (progress.counts.courses < 1) {
      throw new Error('Expected user course count >= 1');
    }
    if (progress.counts.quizzesAttempted < 1) {
      throw new Error('Expected user quizzesAttempted count >= 1');
    }
    const thisCourseProgress = progress.courseProgress.find((c) => c.courseId === course.id);
    if (!thisCourseProgress) {
      throw new Error('Expected course completion entry for ML course');
    }
    if (!Array.isArray(progress.recentCourses) || progress.recentCourses.length < 1) {
      throw new Error('Expected progress.recentCourses to include user courses');
    }
    console.log(`  ✅ Course "${thisCourseProgress.courseTitle}": ${thisCourseProgress.completedQuizzes}/${thisCourseProgress.totalQuizzes} quizzes (${thisCourseProgress.completionPercentage}%)`);

    // 5. Test Latest Quiz Review & Quiz Count Bounds (1-25) & Delete Quiz
    console.log('\n[Test 5] Testing quiz review endpoint, 1-25 question bounds, and delete...');
    const reviewRes = await fetch(`${baseUrl}/api/quizzes/${generatedQuiz.id}/attempt/latest`, {
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    const reviewBody = (await reviewRes.json()) as any;
    if (reviewRes.status !== 200 || !Array.isArray(reviewBody.results) || reviewBody.results.length !== 3) {
      throw new Error(`Expected HTTP 200 with 3 review results, got ${reviewRes.status}: ${JSON.stringify(reviewBody)}`);
    }
    console.log(`  ✅ Verified GET /api/quizzes/:id/attempt/latest: score=${reviewBody.score}%`);

    const tooManyRes = await fetch(`${baseUrl}/api/courses/${course.id}/quizzes/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ numQuestions: 26 }),
    });
    if (tooManyRes.status !== 400) {
      throw new Error(`Expected HTTP 400 for numQuestions=26, got ${tooManyRes.status}`);
    }
    console.log('  ✅ Verified numQuestions=26 rejected with HTTP 400');

    const oneQRes = await fetch(`${baseUrl}/api/courses/${course.id}/quizzes/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ numQuestions: 1, difficulty: 'easy', topic: 'Gradient Descent' }),
    });
    const oneQBody = (await oneQRes.json()) as any;
    if (oneQRes.status !== 201 || oneQBody.totalQuestions !== 1) {
      throw new Error(`Expected HTTP 201 with 1 question, got ${oneQRes.status}: ${JSON.stringify(oneQBody)}`);
    }
    extraQuizId = oneQBody.id;
    console.log('  ✅ Verified numQuestions=1 with difficulty & topic accepted (HTTP 201)');

    const delQuizRes = await fetch(`${baseUrl}/api/quizzes/${extraQuizId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    if (delQuizRes.status !== 200) {
      throw new Error(`Expected HTTP 200 deleting quiz, got ${delQuizRes.status}`);
    }
    extraQuizId = null;
    console.log('  ✅ Verified DELETE /api/quizzes/:id');

    // 6. Test Manual Text Note Route & Unified Chat Tutor Mode
    console.log('\n[Test 6] Testing POST /api/materials/:courseId/text and unified Ask AI Tutor mode...');
    const textMatRes = await fetch(`${baseUrl}/api/materials/${course.id}/text`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({
        title: 'Phase3 HTTP Note',
        content: 'Gradient descent iteratively updates model parameters opposite the loss gradient.',
      }),
    });
    const textMatBody = (await textMatRes.json()) as any;
    if (textMatRes.status !== 201 || textMatBody.type !== 'TXT') {
      throw new Error(`Expected HTTP 201 TXT material, got ${textMatRes.status}: ${JSON.stringify(textMatBody)}`);
    }
    extraNoteId = textMatBody.id;
    extraNotePath = textMatBody.storagePath;
    console.log(`  ✅ Verified POST /api/materials/:courseId/text created "${textMatBody.name}"`);

    const tutorChatRes = await fetch(`${baseUrl}/api/courses/${course.id}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({
        question: 'Explain gradient descent simply.',
        mode: 'tutor',
        history: [
          { role: 'user', content: 'Hello tutor' },
          { role: 'assistant', content: 'Hi! What would you like to study?' },
        ],
      }),
    });
    const tutorChatBody = (await tutorChatRes.json()) as any;
    if (tutorChatRes.status !== 200 || !tutorChatBody.answer) {
      throw new Error(`Expected HTTP 200 from unified Tutor mode chat, got ${tutorChatRes.status}: ${JSON.stringify(tutorChatBody)}`);
    }
    if (tutorChatBody.threadId) testThreadIds.push(tutorChatBody.threadId);
    console.log(`  ✅ Verified POST /api/courses/:id/chat with mode="tutor" returned ${tutorChatBody.answer.length} chars`);

    // 7. Test Assignment Multipart File Upload & Delete Assignment
    console.log('\n[Test 7] Testing assignment multipart file upload & delete...');
    const form = new FormData();
    form.append('title', 'Phase3 Multipart Upload Essay');
    form.append(
      'file',
      new Blob(
        ['Supervised learning maps labeled inputs to outputs while gradient descent minimizes error.'],
        { type: 'text/plain' }
      ),
      'assignment.txt'
    );
    const assignRes = await fetch(`${baseUrl}/api/courses/${course.id}/assignments`, {
      method: 'POST',
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
      body: form,
    });
    const assignBody = (await assignRes.json()) as any;
    if (assignRes.status !== 201 || typeof assignBody.score !== 'number' || !assignBody.content) {
      throw new Error(`Expected HTTP 201 graded file assignment, got ${assignRes.status}: ${JSON.stringify(assignBody)}`);
    }
    console.log(`  ✅ Verified file assignment evaluated cleanly: score=${assignBody.score}/10`);

    const delAssignRes = await fetch(`${baseUrl}/api/courses/${course.id}/assignments/${assignBody.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    if (delAssignRes.status !== 200) {
      throw new Error(`Expected HTTP 200 deleting assignment, got ${delAssignRes.status}`);
    }
    console.log('  ✅ Verified DELETE /api/courses/:id/assignments/:assignmentId');

    // 8. Test 650-char question (>500), batched UNNEST vector processing, and security/rate headers
    console.log('\n[Test 8] Testing >500-char chat limit fix, batched vector processing, and security headers...');
    await processingService.processMaterial(extraNoteId);
    const indexedChunks = await prisma.documentChunk.count({
      where: { materialId: extraNoteId },
    });
    if (indexedChunks < 1) {
      throw new Error('Expected batched UNNEST processing to index at least 1 DocumentChunk');
    }
    console.log(`  ✅ Verified batched UNNEST insert indexed ${indexedChunks} chunk(s) cleanly`);

    const longQuestion = `Please explain carefully how gradient descent updates weights using step size learning rates. ${'Repeat context check. '.repeat(28)}`.slice(0, 650);
    const longChatRes = await fetch(`${baseUrl}/api/courses/${course.id}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ question: longQuestion, mode: 'strict' }),
    });
    const longChatBody = (await longChatRes.json()) as any;
    if (longChatRes.status !== 200 || !longChatBody.answer) {
      throw new Error(`Expected HTTP 200 for ${longQuestion.length}-char question, got ${longChatRes.status}: ${JSON.stringify(longChatBody)}`);
    }
    if (longChatBody.threadId) testThreadIds.push(longChatBody.threadId);
    const hasHelmetHeader = longChatRes.headers.get('x-content-type-options') === 'nosniff';
    const hasRateHeader = Boolean(longChatRes.headers.get('ratelimit') || longChatRes.headers.get('ratelimit-policy'));
    if (!hasHelmetHeader || !hasRateHeader) {
      throw new Error(`Missing expected security/rate-limit headers (helmet=${hasHelmetHeader}, ratelimit=${hasRateHeader})`);
    }
    console.log(`  ✅ Verified ${longQuestion.length}-char question accepted (HTTP 200) + helmet & rate-limit headers`);

    // 9. Test Step-by-Step Teaching Engine (Blueprint -> Edit Outline -> SSE Stream -> Deep Dive -> Doubt -> Complete)
    console.log('\n[Test 9] Testing Automated Step-by-Step Teaching Engine...');
    const bpRes = await fetch(`${baseUrl}/api/courses/${course.id}/curriculum/blueprint`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({
        sourceType: 'TOPIC',
        topic: 'Linear Regression & Gradient Descent Basics',
        level: 'BEGINNER',
      }),
    });
    const bpBody = (await bpRes.json()) as any;
    if (bpRes.status !== 201 || !bpBody.id || !Array.isArray(bpBody.units) || bpBody.units.length < 2) {
      throw new Error(`Expected HTTP 201 curriculum blueprint with units, got ${bpRes.status}: ${JSON.stringify(bpBody)}`);
    }
    testTrackId = bpBody.id;
    console.log(`  ✅ Created blueprint "${bpBody.title}" with ${bpBody.units.length} part(s)`);

    // Patch outline (keep first 2 units cleanly)
    const keptUnits = bpBody.units.slice(0, 2).map((u: any) => ({
      id: u.id,
      moduleTitle: u.moduleTitle,
      title: u.title,
      estimatedMinutes: u.estimatedMinutes,
      learningObjectives: u.learningObjectives,
      searchQueries: u.searchQueries,
    }));
    const patchRes = await fetch(`${baseUrl}/api/courses/${course.id}/curriculum/${testTrackId}/units`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ units: keptUnits }),
    });
    const patchedBody = (await patchRes.json()) as any;
    if (patchRes.status !== 200 || patchedBody.units.length !== keptUnits.length) {
      throw new Error(`Expected HTTP 200 patching curriculum units, got ${patchRes.status}`);
    }
    console.log(`  ✅ Verified outline patch updated units cleanly (${patchedBody.units.length} units)`);

    const firstUnitId = patchedBody.units[0].id as string;

    // Stream lesson via SSE
    const streamRes = await fetch(`${baseUrl}/api/curriculum/units/${firstUnitId}/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ force: false }),
    });
    if (streamRes.status !== 200 || !streamRes.headers.get('content-type')?.includes('text/event-stream')) {
      throw new Error(`Expected SSE text/event-stream response, got ${streamRes.status}`);
    }
    const sseText = await streamRes.text();
    if (!sseText.includes('event: chunk') || !sseText.includes('event: done')) {
      throw new Error(`Expected chunk & done SSE events in lesson stream, got: ${sseText.slice(0, 300)}`);
    }
    console.log(`  ✅ Verified SSE lesson stream emitted live chunks and done event (${sseText.length} bytes)`);

    // Verify GET unit strips microCheck correctAnswer before completion
    const unitRes = await fetch(`${baseUrl}/api/curriculum/units/${firstUnitId}`, {
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    const unitBody = (await unitRes.json()) as any;
    if (unitRes.status !== 200 || !unitBody.contentMarkdown) {
      throw new Error(`Expected persisted lesson content on GET unit, got ${unitRes.status}`);
    }
    if (unitBody.microCheck?.items?.[0]?.correctAnswer !== undefined) {
      throw new Error('SECURITY VIOLATION: Lesson microCheck leaked correctAnswer before completion!');
    }
    console.log('  ✅ Verified lesson content persisted and microCheck answer keys stripped');

    // Verify Deep Dive & Doubt
    const deepRes = await fetch(`${baseUrl}/api/curriculum/units/${firstUnitId}/deep-dive`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ mode: 'simplify' }),
    });
    const deepBody = (await deepRes.json()) as any;
    if (deepRes.status !== 201 || !deepBody.deepDive?.contentMarkdown) {
      throw new Error(`Expected HTTP 201 deep-dive note, got ${deepRes.status}`);
    }

    const doubtRes = await fetch(`${baseUrl}/api/curriculum/units/${firstUnitId}/doubt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ question: 'Why do we use a learning rate instead of big steps?' }),
    });
    const doubtBody = (await doubtRes.json()) as any;
    if (doubtRes.status !== 200 || !doubtBody.answer) {
      throw new Error(`Expected HTTP 200 unit doubt answer, got ${doubtRes.status}`);
    }
    console.log('  ✅ Verified lesson deep-dive & inline unit doubt routes');

    // Complete unit with answers & verify grading + nextUnitId + track delete
    const checkCount = unitBody.microCheck?.items?.length ?? 0;
    const sampleAnswers = checkCount > 0 ? Array(checkCount).fill(0) : undefined;
    const completeRes = await fetch(`${baseUrl}/api/curriculum/units/${firstUnitId}/complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify(sampleAnswers ? { answers: sampleAnswers } : {}),
    });
    const completeBody = (await completeRes.json()) as any;
    if (completeRes.status !== 200 || !completeBody.completed || !completeBody.nextUnitId) {
      throw new Error(`Expected unit completion with nextUnitId, got ${completeRes.status}: ${JSON.stringify(completeBody)}`);
    }
    console.log(`  ✅ Verified unit completion (score=${completeBody.microCheckScore}%) and nextUnitId`);

    const delTrackRes = await fetch(`${baseUrl}/api/courses/${course.id}/curriculum/${testTrackId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    if (delTrackRes.status !== 200) {
      throw new Error(`Expected HTTP 200 deleting track, got ${delTrackRes.status}`);
    }
    testTrackId = null;
    console.log('  ✅ Verified DELETE /api/courses/:id/curriculum/:trackId');

    // 10. Test Part 3 Upgrades (Hybrid RAG + Metadata Coverage + Persistent Chat Threads + Async Durable Quiz + Study Plan Task Toggle)
    console.log('\n[Test 10] Testing Hybrid RAG, chat thread persistence, async durable quiz worker, and study plan task checkboxes...');

    // 10a. Hybrid RAG + Material coverage check
    const updatedMat = await prisma.material.findUniqueOrThrow({
      where: { id: extraNoteId },
      select: { totalChunks: true, indexedChunks: true },
    });
    const ragHits = await retrieveCourseChunks({
      courseId: course.id,
      materialId: extraNoteId,
      queryText: 'gradient descent loss gradient weights',
      limit: 3,
      expandNeighbors: true,
    });
    if (
      (updatedMat.indexedChunks ?? 0) < 1 ||
      (updatedMat.totalChunks ?? 0) < 1 ||
      ragHits.length === 0
    ) {
      throw new Error('Expected material chunk coverage metrics and Hybrid RAG hit');
    }
    console.log(
      `  ✅ Verified Hybrid RAG (${ragHits.length} hit(s)) & coverage (${updatedMat.indexedChunks}/${updatedMat.totalChunks})`
    );

    // 10b. Persistent Chat Threads (follow-up + list + get + delete)
    const firstThreadId = testThreadIds[0];
    if (!firstThreadId) {
      throw new Error('Expected chat turn in Test 6 to create and return threadId');
    }
    const threadsListRes = await fetch(`${baseUrl}/api/courses/${course.id}/chat/threads`, {
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    const threadsList = (await threadsListRes.json()) as any[];
    if (threadsListRes.status !== 200 || !threadsList.some((t) => t.id === firstThreadId)) {
      throw new Error(`Expected created thread in GET /chat/threads, got ${threadsListRes.status}`);
    }
    const threadDetailRes = await fetch(`${baseUrl}/api/courses/${course.id}/chat/threads/${firstThreadId}`, {
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    const threadDetail = (await threadDetailRes.json()) as any;
    if (threadDetailRes.status !== 200 || !Array.isArray(threadDetail.messages) || threadDetail.messages.length < 1) {
      throw new Error('Expected persisted message inside GET /chat/threads/:threadId');
    }
    const delThreadRes = await fetch(`${baseUrl}/api/courses/${course.id}/chat/threads/${firstThreadId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    if (delThreadRes.status !== 200) {
      throw new Error(`Expected HTTP 200 deleting thread, got ${delThreadRes.status}`);
    }
    console.log('  ✅ Verified persistent Ask AI threads (list, fetch messages, delete)');

    // 10c. Durable Async Quiz Generation via BackgroundJob worker
    jobQueue.start();
    const asyncRes = await fetch(`${baseUrl}/api/courses/${course.id}/quizzes/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ numQuestions: 2, async: true }),
    });
    const asyncBody = (await asyncRes.json()) as any;
    if (asyncRes.status !== 202 || asyncBody.status !== 'GENERATING') {
      throw new Error(`Expected HTTP 202 GENERATING for async quiz, got ${asyncRes.status}: ${JSON.stringify(asyncBody)}`);
    }
    asyncQuizId = asyncBody.id;

    let finalAsyncQuiz: any = null;
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise((r) => setTimeout(r, 1500));
      const row = await prisma.quiz.findUnique({ where: { id: asyncQuizId! } });
      if (row && row.status !== 'GENERATING') {
        finalAsyncQuiz = row;
        break;
      }
    }
    if (!finalAsyncQuiz || finalAsyncQuiz.status !== 'READY') {
      throw new Error(`Expected async quiz worker to complete cleanly, got status=${finalAsyncQuiz?.status} (${finalAsyncQuiz?.errorMessage})`);
    }
    console.log(`  ✅ Verified durable async quiz worker transitioned GENERATING -> READY`);

    // 10d. Study Plan Generation & Interactive Task Checkbox Persistence
    const existingPlan = await prisma.studyPlan.findUnique({
      where: { studentId_courseId: { studentId: userId, courseId: course.id } },
    });
    const spRes = await fetch(`${baseUrl}/api/courses/${course.id}/study-plan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ hoursPerWeek: 6, goal: 'Master gradients cleanly' }),
    });
    const spBody = (await spRes.json()) as any;
    if (spRes.status !== 201 || !spBody.plan?.weeklySchedule?.[0]?.tasks?.length) {
      throw new Error(`Expected HTTP 201 study plan with weekly tasks, got ${spRes.status}`);
    }
    if (!existingPlan) createdStudyPlanId = spBody.id;

    const toggleRes = await fetch(`${baseUrl}/api/courses/${course.id}/study-plan/task`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({ scheduleIndex: 0, taskIndex: 0, completed: true }),
    });
    const toggleBody = (await toggleRes.json()) as any;
    if (toggleRes.status !== 200 || toggleBody.plan?.weeklySchedule?.[0]?.completedTasks?.[0] !== true) {
      throw new Error(`Expected interactive task checkbox to persist true, got ${toggleRes.status}`);
    }
    console.log('  ✅ Verified study plan structured output + interactive checkbox persistence');

    // 11. Test Part 4 Endpoints (Material Reader, AI Metrics, OpenAPI, Request ID & RAG Assignment Grading)
    console.log('\n[Test 11] Testing Part 4 Material Reader, AI Metrics, OpenAPI docs, and RAG assignment grading...');

    const readerRes = await fetch(`${baseUrl}/api/materials/${extraNoteId}/reader`, {
      headers: {
        Authorization: `Bearer test_token_${userClerkId}`,
        'X-Request-Id': 'phase3-e2e-req-1',
      },
    });
    const readerBody = (await readerRes.json()) as any;
    if (
      readerRes.status !== 200 ||
      readerRes.headers.get('x-request-id') !== 'phase3-e2e-req-1' ||
      readerBody.id !== extraNoteId ||
      !Array.isArray(readerBody.chunks)
    ) {
      throw new Error(`Expected HTTP 200 material reader + X-Request-Id echo, got ${readerRes.status}`);
    }

    const docsRes = await fetch(`${baseUrl}/api/docs.json`);
    const docsBody = (await docsRes.json()) as any;
    if (docsRes.status !== 200 || !docsBody.paths?.['/api/materials/{materialId}/reader']) {
      throw new Error(`Expected OpenAPI 3.1 JSON spec at /api/docs.json, got ${docsRes.status}`);
    }

    const metricsRes = await fetch(`${baseUrl}/api/metrics/ai`, {
      headers: { Authorization: `Bearer test_token_${userClerkId}` },
    });
    const metricsBody = (await metricsRes.json()) as any;
    if (metricsRes.status !== 200 || (metricsBody.totalCalls ?? 0) < 1) {
      throw new Error(`Expected populated AI telemetry metrics, got ${JSON.stringify(metricsBody)}`);
    }

    const p4AssignRes = await fetch(`${baseUrl}/api/courses/${course.id}/assignments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer test_token_${userClerkId}`,
      },
      body: JSON.stringify({
        title: 'Gradient Descent Reflection',
        text: 'Gradient descent updates weights iteratively opposite the gradient of the loss function to minimize error.',
      }),
    });
    const p4AssignBody = (await p4AssignRes.json()) as any;
    if (
      p4AssignRes.status !== 201 ||
      typeof p4AssignBody.score !== 'number' ||
      !p4AssignBody.feedback
    ) {
      throw new Error(`Expected HTTP 201 RAG-graded assignment, got ${p4AssignRes.status}: ${JSON.stringify(p4AssignBody)}`);
    }
    createdAssignmentId = p4AssignBody.id;
    console.log(
      `  ✅ Verified Reader API, OpenAPI docs, AI Metrics (${metricsBody.totalCalls} calls), & RAG assignment grading (score=${p4AssignBody.score}/100)`
    );

    console.log('\n🎉 ALL PHASE 3 & PHASE 4 VERIFICATION CHECKS PASSED SUCCESSFULLY!');
  } finally {
    // Cleanup
    console.log('\n🧹 Cleaning up Phase 3 test artifacts...');
    jobQueue.stop();
    if (httpServer) {
      await new Promise((resolve) => httpServer?.close(resolve));
    }
    if (testThreadIds.length > 0) {
      await prisma.chatThread.deleteMany({ where: { id: { in: testThreadIds } } }).catch(() => {});
    }
    if (createdStudyPlanId) {
      await prisma.studyPlan.delete({ where: { id: createdStudyPlanId } }).catch(() => {});
    }
    if (createdAssignmentId) {
      await prisma.assignment.delete({ where: { id: createdAssignmentId } }).catch(() => {});
    }
    if (asyncQuizId) {
      await prisma.quizAttempt.deleteMany({ where: { quizId: asyncQuizId } }).catch(() => {});
      await prisma.quiz.delete({ where: { id: asyncQuizId } }).catch(() => {});
    }
    if (extraNoteId || asyncQuizId) {
      const entityIds = [extraNoteId, asyncQuizId].filter((x): x is string => Boolean(x));
      if (entityIds.length > 0) {
        await prisma.backgroundJob.deleteMany({ where: { entityId: { in: entityIds } } }).catch(() => {});
      }
    }
    if (testTrackId) {
      await prisma.curriculumTrack.delete({ where: { id: testTrackId } }).catch(() => {});
    }
    if (extraQuizId) {
      await prisma.quizAttempt.deleteMany({ where: { quizId: extraQuizId } });
      await prisma.quiz.delete({ where: { id: extraQuizId } }).catch(() => {});
    }
    if (testQuizId) {
      await prisma.quizAttempt.deleteMany({ where: { quizId: testQuizId } });
      await prisma.quiz.delete({ where: { id: testQuizId } }).catch(() => {});
    }
    if (extraNotePath) {
      const { storageProvider } = await import('../src/services/storage/localStorageProvider');
      await storageProvider.delete(extraNotePath).catch(() => {});
    }
    if (extraNoteId) {
      await prisma.documentChunk.deleteMany({ where: { materialId: extraNoteId } }).catch(() => {});
      await prisma.material.delete({ where: { id: extraNoteId } }).catch(() => {});
    }
    if (tempMaterialId) {
      await prisma.documentChunk.deleteMany({ where: { materialId: tempMaterialId } }).catch(() => {});
      await prisma.material.delete({ where: { id: tempMaterialId } }).catch(() => {});
    }
    await prisma.$disconnect();
    console.log('✅ Cleanup complete. Seed data preserved.');
  }
}

main().catch((err) => {
  console.error('\n❌ Phase 3 Verification Failed:', err);
  process.exit(1);
});
