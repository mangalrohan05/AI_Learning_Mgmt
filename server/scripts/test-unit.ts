import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { MaterialType } from '@prisma/client';
import { Webhook } from 'svix';

// Provide safe deterministic defaults before importing env/app so unit tests run completely offline in CI
process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_TOKENS = 'true';
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/ai_lms_test';
process.env.DIRECT_URL ||= 'postgresql://test:test@localhost:5432/ai_lms_test';
process.env.CLERK_SECRET_KEY ||= 'sk_test_unit_ci_dummy_key';
process.env.GEMINI_API_KEY ||= 'AIza_unit_ci_dummy_key';
process.env.GROQ_API_KEY ||= 'gsk_unit_ci_dummy_key';
process.env.CLERK_WEBHOOK_SECRET ||= 'whsec_dGVzdF9zZWNyZXRfMzJfYnl0ZXNfbG9uZ19jaV9rZXk=';

async function main() {
  const { parseListQuery, toPaginatedResult } = await import('../src/lib/pagination');
  const { formatMaterialSourceName } = await import('../src/lib/rag');
  const { chatCache } = await import('../src/lib/chatCache');
  const { validateFileSize, EXTENSION_MAP, MIME_TYPE_MAP } = await import('../src/middleware/upload');
  const { AppError } = await import('../src/middleware/errorHandler');
  const { aiTelemetry, extractUsageMeta } = await import('../src/lib/telemetry');
  const { openApiSpec, renderDocsHtml } = await import('../src/docs/openapi');
  const { signGuestToken, verifyGuestToken } = await import('../src/lib/guestAuth');
  const {
    buildAlgorithmicBlueprint,
    normalizeGeneratedStudyPlan,
  } = await import('../src/lib/studyPlanner');
  const { sscBankService, SscBankService } = await import('../src/services/sscBankService');
  const { scoreAttemptPaper, evaluateDestTyping } = await import('../src/lib/sscScoring');
  const {
    normalizeEmbeddedTables,
    isBrokenTableOrMatchQuestion,
    hasMarkdownTable,
    renderQuestionTextAsHtml,
  } = await import('../src/lib/sscTableParser');
  const { gateBankService } = await import('../src/services/gateBankService');
  const { scoreGateAttempt } = await import('../src/lib/gateScoring');
  const {
    formatGateAssessmentDownload,
    buildGateStudyMaterialContent,
  } = await import('../src/lib/gateExport');
  const {
    formatSscAssessmentDownload,
    buildSscStudyMaterialContent,
  } = await import('../src/lib/sscExport');
  const { prisma } = await import('../src/lib/prisma');
  const { app } = await import('../src/app');

  let passed = 0;
  async function runCase(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  PASS: ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`  FAIL: ${name}`);
      throw err;
    }
  }

  console.log('Running fast offline unit & HTTP contract tests...\n');

  await runCase('Pagination helper defaults, bounds clamping, and page counts', () => {
    const def = parseListQuery({});
    assert.equal(def.page, 1);
    assert.equal(def.limit, 12);
    assert.equal(def.skip, 0);
    assert.equal(def.paginated, false);

    const clamped = parseListQuery({ search: '  graphs  ', page: '3', limit: '999' });
    assert.equal(clamped.search, 'graphs');
    assert.equal(clamped.page, 3);
    assert.equal(clamped.limit, 50);
    assert.equal(clamped.skip, 100);
    assert.equal(clamped.paginated, true);

    const pageObj = toPaginatedResult(['a', 'b'], 25, 2, 10);
    assert.equal(pageObj.totalPages, 3);
  });

  await runCase('RAG citation label formatting for pages, ranges, and headings', () => {
    assert.equal(formatMaterialSourceName('notes.pdf', { page: 4 }), 'notes.pdf (p. 4)');
    assert.equal(
      formatMaterialSourceName('notes.pdf', { pageStart: 2, pageEnd: 5 }),
      'notes.pdf (pp. 2-5)'
    );
    assert.equal(
      formatMaterialSourceName('guide.md', { heading: 'Backpropagation' }),
      'guide.md — Backpropagation'
    );
    assert.equal(formatMaterialSourceName('plain.txt', null), 'plain.txt');
  });

  await runCase('ChatCache key normalization, isolation, and course invalidation', () => {
    chatCache.clearAll();
    chatCache.set('c1', undefined, '  What is   BFS? ', {
      answer: 'Breadth-first search.',
      sources: [{ materialName: 'algo.txt', snippet: 'BFS explores level by level.' }],
    });
    chatCache.set('c2', 'm2', 'What is DFS?', {
      answer: 'Depth-first search.',
      sources: [],
    });

    const hit = chatCache.get('c1', undefined, 'what is bfs?');
    assert.ok(hit);
    assert.equal(hit.cached, true);
    assert.equal(hit.answer, 'Breadth-first search.');

    chatCache.clearCourse('c1');
    assert.equal(chatCache.get('c1', undefined, 'what is bfs?'), null);
    assert.ok(chatCache.get('c2', 'm2', 'What is DFS?'));
    chatCache.clearAll();
  });

  await runCase('Upload MIME/extension map and file-size validation limits', () => {
    assert.equal(EXTENSION_MAP['.pdf'], MaterialType.PDF);
    assert.equal(MIME_TYPE_MAP['audio/mpeg'], MaterialType.AUDIO);
    validateFileSize({ size: 5 * 1024 * 1024 } as Express.Multer.File, MaterialType.PDF);

    assert.throws(
      () => validateFileSize({ size: 60 * 1024 * 1024 } as Express.Multer.File, MaterialType.PDF),
      (err: unknown) => err instanceof AppError && err.statusCode === 400
    );
    assert.throws(
      () => validateFileSize({ size: 30 * 1024 * 1024 } as Express.Multer.File, MaterialType.AUDIO),
      (err: unknown) => err instanceof AppError && err.statusCode === 400
    );
  });

  await runCase('AI telemetry tracker & token metadata extractor', () => {
    const before = aiTelemetry.getSnapshot().totalCalls;
    const usage = extractUsageMeta({
      usage_metadata: { input_tokens: 120, output_tokens: 45, total_tokens: 165 },
    });
    assert.deepEqual(usage, { input_tokens: 120, output_tokens: 45, total_tokens: 165 });

    aiTelemetry.record({
      operation: 'unit_test_op',
      model: 'gemini-2.5-flash',
      durationMs: 42,
      success: true,
      usage,
    });
    const after = aiTelemetry.getSnapshot();
    assert.equal(after.totalCalls, before + 1);
    assert.ok(after.totalInputTokens >= 120);
    assert.ok(after.totalOutputTokens >= 45);
  });

  await runCase('OpenAPI specification & self-contained docs HTML contract', () => {
    assert.equal(openApiSpec.openapi, '3.1.0');
    assert.ok('/api/materials/{materialId}/reader' in openApiSpec.paths);
    assert.ok('/api/courses/{id}/members' in openApiSpec.paths);
    assert.ok('/api/webhooks/clerk' in openApiSpec.paths);
    const html = renderDocsHtml();
    assert.ok(html.toLowerCase().includes('<!doctype html>'));
    assert.ok(html.includes('/api/docs.json'));
    assert.ok(!html.includes('cdn.jsdelivr.net'));
  });

  // Ephemeral HTTP server checks (mocking Prisma user/course lookups cleanly in-memory)
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  const origUserFindUnique = prisma.user.findUnique;
  const origUserCreate = prisma.user.create;
  const origUserUpsert = prisma.user.upsert;
  const origUserDeleteMany = prisma.user.deleteMany;
  const origCourseFindUnique = prisma.course.findUnique;
  const origCourseFindMany = prisma.course.findMany;
  const origEnrollmentCreateMany = prisma.enrollment.createMany;
  const origQueryRaw = prisma.$queryRaw;

  (prisma as any).$queryRaw = async () => [{ '?column?': 1 }];

  try {
    await runCase('HTTP /health, X-Request-Id propagation, OpenAPI docs, and 401 auth guard', async () => {
      const healthRes = await fetch(`${baseUrl}/health`, {
        headers: { 'x-request-id': 'unit-req-123' },
      });
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers.get('x-request-id'), 'unit-req-123');
      const healthJson = (await healthRes.json()) as { status: string };
      assert.equal(healthJson.status, 'ok');

      const docsJsonRes = await fetch(`${baseUrl}/api/docs.json`);
      assert.equal(docsJsonRes.status, 200);
      const specJson = (await docsJsonRes.json()) as { openapi: string };
      assert.equal(specJson.openapi, '3.1.0');

      const docsHtmlRes = await fetch(`${baseUrl}/api/docs`);
      assert.equal(docsHtmlRes.status, 200);
      assert.ok((docsHtmlRes.headers.get('content-type') || '').includes('text/html'));

      const unauthCourses = await fetch(`${baseUrl}/api/courses`);
      assert.equal(unauthCourses.status, 401);

      const unauthMetrics = await fetch(`${baseUrl}/api/metrics/ai`);
      assert.equal(unauthMetrics.status, 401);
    });

    await runCase('HTTP /api/metrics/ai & OWNER_ONLY upload policy guard (403 for student)', async () => {
      (prisma.user as any).findUnique = async ({ where }: any) => {
        if (where.clerkId === 'unit_student') {
          return {
            id: 'stu_1',
            clerkId: 'unit_student',
            email: 'student@example.com',
            name: 'Student',
            role: 'STUDENT',
          };
        }
        return null;
      };
      (prisma.course as any).findUnique = async () => ({
        id: 'course_locked',
        ownerId: 'owner_1',
        uploadPolicy: 'OWNER_ONLY',
        enrollments: [{ userId: 'stu_1' }],
      });

      const metricsRes = await fetch(`${baseUrl}/api/metrics/ai`, {
        headers: { Authorization: 'Bearer test_token_unit_student' },
      });
      assert.equal(metricsRes.status, 200);
      const metricsJson = (await metricsRes.json()) as { totalCalls: number };
      assert.ok(metricsJson.totalCalls >= 1);

      const uploadBlocked = await fetch(`${baseUrl}/api/materials/course_locked/text`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_token_unit_student',
        },
        body: JSON.stringify({ title: 'Blocked', content: 'Should fail with 403.' }),
      });
      assert.equal(uploadBlocked.status, 403);
    });

    await runCase('Svix Clerk webhook rejects tampered signatures and syncs verified users', async () => {
      const secret = process.env.CLERK_WEBHOOK_SECRET!;
      const payload = JSON.stringify({
        type: 'user.created',
        data: {
          id: 'clerk_wh_1',
          first_name: 'Ada',
          last_name: 'Lovelace',
          primary_email_address_id: 'em_1',
          email_addresses: [{ id: 'em_1', email_address: 'ada@example.com' }],
        },
      });

      const missingHdr = await fetch(`${baseUrl}/api/webhooks/clerk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      assert.equal(missingHdr.status, 400);

      const invalidSig = await fetch(`${baseUrl}/api/webhooks/clerk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': 'msg_bad',
          'svix-timestamp': String(Math.floor(Date.now() / 1000)),
          'svix-signature': 'v1,invalid_signature',
        },
        body: payload,
      });
      assert.equal(invalidSig.status, 400);

      let upsertedArgs: any = null;
      (prisma.course as any).findMany = async () => [];
      (prisma.user as any).upsert = async (args: any) => {
        upsertedArgs = args;
        return { id: 'db_ada', ...args.create };
      };
      (prisma.user as any).deleteMany = async () => ({ count: 1 });

      const wh = new Webhook(secret);
      const msgId = `msg_${Date.now()}`;
      const ts = new Date();
      const signature = wh.sign(msgId, ts, payload);

      const validRes = await fetch(`${baseUrl}/api/webhooks/clerk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': msgId,
          'svix-timestamp': String(Math.floor(ts.getTime() / 1000)),
          'svix-signature': signature,
        },
        body: payload,
      });
      assert.equal(validRes.status, 200);
      const validJson = (await validRes.json()) as { received: boolean; synced: boolean };
      assert.equal(validJson.received, true);
      assert.equal(validJson.synced, true);
      assert.equal(upsertedArgs.where.clerkId, 'clerk_wh_1');
      assert.equal(upsertedArgs.create.email, 'ada@example.com');
      assert.equal(upsertedArgs.create.name, 'Ada Lovelace');

      const delPayload = JSON.stringify({
        type: 'user.deleted',
        data: { id: 'clerk_wh_1' },
      });
      const delMsgId = `msg_del_${Date.now()}`;
      const delSig = wh.sign(delMsgId, ts, delPayload);
      const delRes = await fetch(`${baseUrl}/api/webhooks/clerk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': delMsgId,
          'svix-timestamp': String(Math.floor(ts.getTime() / 1000)),
          'svix-signature': delSig,
        },
        body: delPayload,
      });
      assert.equal(delRes.status, 200);
      const delJson = (await delRes.json()) as { deleted: number };
      assert.equal(delJson.deleted, 1);
    });

    await runCase('Signed guest session issuance, HMAC verification & /api/auth/me', async () => {
      const signed = signGuestToken('guest_unit_1234');
      assert.ok(signed.token.startsWith('guest.'));
      const verified = verifyGuestToken(signed.token);
      assert.ok(verified);
      assert.equal(verified.sub, 'guest_unit_1234');
      assert.equal(verifyGuestToken(`${signed.token}tampered`), null);

      let createdGuest: any = null;
      (prisma.user as any).create = async ({ data }: any) => {
        createdGuest = { id: 'db_guest_1', ...data, createdAt: new Date() };
        return createdGuest;
      };
      (prisma.course as any).findMany = async () => [{ id: 'seed_course_ml_01' }];
      (prisma.enrollment as any).createMany = async () => ({ count: 1 });
      (prisma.user as any).findUnique = async ({ where }: any) => {
        if (createdGuest && where.clerkId === createdGuest.clerkId) return createdGuest;
        return null;
      };

      const guestRes = await fetch(`${baseUrl}/api/auth/guest`, { method: 'POST' });
      assert.equal(guestRes.status, 201);
      const guestJson = (await guestRes.json()) as {
        token: string;
        expiresAt: string;
        user: { clerkId: string; isGuest: boolean };
      };
      assert.ok(guestJson.token.startsWith('guest.'));
      assert.equal(guestJson.user.isGuest, true);
      assert.ok(guestJson.user.clerkId.startsWith('guest_'));

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${guestJson.token}` },
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as { isGuest: boolean; clerkId: string };
      assert.equal(meJson.isGuest, true);
      assert.equal(meJson.clerkId, guestJson.user.clerkId);

      const badGuestMe = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${guestJson.token}x` },
      });
      assert.equal(badGuestMe.status, 401);
    });

    await runCase('Project-scoped assistant validation & OpenAPI contract', async () => {
      const emptyRes = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: '   ' }),
      });
      assert.equal(emptyRes.status, 400);

      const tooLongRes = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'x'.repeat(601) }),
      });
      assert.equal(tooLongRes.status, 400);

      const badNudgeMood = await fetch(`${baseUrl}/api/assistant/nudge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mood: 'unknown_mood' }),
      });
      assert.equal(badNudgeMood.status, 400);

      const { nudgeModel } = await import('../src/lib/ai');
      const origInvoke = nudgeModel.invoke.bind(nudgeModel);
      (nudgeModel as any).invoke = async () => ({
        content: '"Is today playday or studyday, Rohan?"',
      });
      try {
        const nudgeRes = await fetch(`${baseUrl}/api/assistant/nudge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userName: 'Rohan',
            pageContext: 'dashboard',
            mood: 'teasy',
          }),
        });
        assert.equal(nudgeRes.status, 200);
        const nudgeJson = (await nudgeRes.json()) as { comment: string; mood: string };
        assert.equal(nudgeJson.comment, 'Is today playday or studyday, Rohan?');
        assert.equal(nudgeJson.mood, 'teasy');
      } finally {
        (nudgeModel as any).invoke = origInvoke;
      }

      const docsJson = (await (await fetch(`${baseUrl}/api/docs.json`)).json()) as {
        paths: Record<string, unknown>;
      };
      assert.ok('/api/assistant/chat' in docsJson.paths);
      assert.ok('/api/assistant/nudge' in docsJson.paths);
    });

    await runCase('Algorithmic study planner handles extended surplus vs tight sprint horizons', () => {
      const sparseCourseCtx = {
        courseTitle: 'Organic Chemistry I',
        materialTopics: [
          { name: 'SN1 vs SN2 Reactions', chunksCount: 8 },
          { name: 'Stereochemistry Basics', chunksCount: 6 },
        ],
        lessonUnits: [],
        weakTopics: ['E2 anti-periplanar geometry'],
        assignmentGaps: [],
        averageQuizScore: 68,
      };

      const now = Date.UTC(2026, 0, 1, 0, 0, 0);
      // 70 days ahead at 8 hrs/week = 80 available hrs vs ~4.5h core workload -> EXTENDED_MASTERY
      const extended = buildAlgorithmicBlueprint(sparseCourseCtx, {
        hoursPerWeek: 8,
        examDate: '2026-03-12',
        pacePreference: 'adaptive',
        nowMs: now,
      });
      assert.equal(extended.horizonProfile, 'EXTENDED_MASTERY');
      assert.ok(extended.revisionCyclesPlanned >= 2);
      assert.ok(extended.mockExamsPlanned >= 2);
      assert.ok(extended.slots.length >= 8);

      // Tight 5-day deadline -> SPRINT
      const sprint = buildAlgorithmicBlueprint(sparseCourseCtx, {
        hoursPerWeek: 6,
        examDate: '2026-01-06',
        nowMs: now,
      });
      assert.equal(sprint.horizonProfile, 'SPRINT');
      assert.ok(sprint.mockExamsPlanned >= 1);

      const normalized = normalizeGeneratedStudyPlan(
        {
          title: 'Organic Chemistry Mastery Roadmap',
          overview: 'Structured plan with spaced cycles and timed mocks.',
          weeklySchedule: extended.slots.map((slot, i) => ({
            id: slot.id,
            period: slot.period,
            phase: slot.phase,
            topic: `Stage ${i + 1}`,
            tasks: ['Task A', 'Task B'],
            estimatedHours: slot.targetHours,
            dependsOn: slot.dependsOn,
          })),
          tips: ['Practice retrieval before re-reading.'],
        },
        extended
      );

      assert.equal(normalized.weeklySchedule.length, extended.slots.length);
      assert.deepEqual(normalized.weeklySchedule[0]?.completedTasks, [false, false]);
      assert.equal(normalized.metadata?.horizonProfile, 'EXTENDED_MASTERY');
      assert.ok((normalized.metadata?.mockExamsPlanned || 0) >= 2);
    });

    await runCase('CORS preflight permits momome.vercel.app, preview domains & rejects unknown origins cleanly', async () => {
      const momomePreflight = await fetch(`${baseUrl}/api/assistant/nudge`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://momome.vercel.app',
          'Access-Control-Request-Method': 'POST',
        },
      });
      assert.ok(momomePreflight.status === 204 || momomePreflight.status === 200);
      assert.equal(
        momomePreflight.headers.get('access-control-allow-origin'),
        'https://momome.vercel.app'
      );

      const previewPreflight = await fetch(`${baseUrl}/api/assistant/nudge`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://ai-learning-mgmt-git-main-rohans-projects-3dc4d017.vercel.app',
          'Access-Control-Request-Method': 'GET',
        },
      });
      assert.equal(
        previewPreflight.headers.get('access-control-allow-origin'),
        'https://ai-learning-mgmt-git-main-rohans-projects-3dc4d017.vercel.app'
      );

      const badPreflight = await fetch(`${baseUrl}/api/assistant/nudge`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://evil-untrusted-site.example.com',
          'Access-Control-Request-Method': 'POST',
        },
      });
      assert.equal(badPreflight.headers.get('access-control-allow-origin'), null);
    });

    await runCase('syncClerkUserSafely relinks email conflict & handles P2002 race cleanly', async () => {
      const { syncClerkUserSafely } = await import('../src/lib/userSync');
      const origUpdate = prisma.user.update;

      let updatedCall: any = null;
      (prisma.user as any).findUnique = async ({ where }: any) => {
        if (where.email === 'rohan@example.com') {
          return {
            id: 'existing_u_1',
            clerkId: 'old_clerk_sub',
            email: 'rohan@example.com',
            name: 'Rohan Mangal',
            role: 'STUDENT',
          };
        }
        return null;
      };
      (prisma.user as any).update = async (args: any) => {
        updatedCall = args;
        return {
          id: args.where.id,
          clerkId: args.data.clerkId,
          email: 'rohan@example.com',
          name: args.data.name,
          role: 'STUDENT',
        };
      };

      try {
        const relinked = await syncClerkUserSafely({
          clerkId: 'new_clerk_sub',
          email: 'rohan@example.com',
          name: 'Rohan',
        });
        assert.equal(relinked.id, 'existing_u_1');
        assert.equal(relinked.clerkId, 'new_clerk_sub');
        assert.equal(updatedCall.data.clerkId, 'new_clerk_sub');

        // Also simulate concurrent P2002 race on insert
        (prisma.user as any).findUnique = async ({ where }: any) => {
          if (where.clerkId === 'raced_sub') {
            return {
              id: 'u_raced',
              clerkId: 'raced_sub',
              email: 'race@example.com',
              name: 'Race Winner',
              role: 'STUDENT',
            };
          }
          return null;
        };
        (prisma.user as any).upsert = async () => {
          const err: any = new Error('Unique constraint failed');
          err.code = 'P2002';
          throw err;
        };

        const recovered = await syncClerkUserSafely({
          clerkId: 'raced_sub',
          email: 'race@example.com',
          name: 'Race Winner',
        });
        assert.equal(recovered.id, 'u_raced');
      } finally {
        (prisma.user as any).update = origUpdate;
      }
    });

    await runCase('SSC bank loads ingested pool, parses PYQ text, and draws unique unseen-first samples', () => {
      const stats = sscBankService.getPoolStats();
      assert.ok(stats.totalQuestions >= 150, `Expected >= 150 questions, got ${stats.totalQuestions}`);
      assert.equal(stats.tier1Ready, true);
      assert.equal(stats.tier2Ready, true);

      // Test unseenFirst priority on QUANT (pick full pool up to 100 -> mark first 5 seen -> verify next draw prefers unseen)
      const quantPool = sscBankService.sampleSectionQuestions({
        section: 'QUANT',
        count: 100,
      });
      assert.ok(quantPool.length >= 30);
      const seenFive = new Set(quantPool.slice(0, 5).map((q) => q.id));

      const freshDraw = sscBankService.sampleSectionQuestions({
        section: 'QUANT',
        count: 25,
        seenIds: seenFive,
        unseenFirst: true,
      });
      assert.equal(freshDraw.length, 25);
      assert.equal(new Set(freshDraw.map((q) => q.id)).size, 25);
      for (const q of freshDraw) {
        assert.equal(seenFive.has(q.id), false, 'Unseen questions must be prioritized cleanly');
      }

      // Verify raw text PYQ block parser
      const parsed = SscBankService.parseTextPyqBlocks(
        'Section: Quantitative Aptitude\nQ1. What is 15% of 200?\n(A) 20\n(B) 30\n(C) 40\n(D) 50\nAnswer: B\nExplanation: 0.15 * 200 = 30.',
        {
          sourceTier: 'TIER_1',
          defaultSection: 'QUANT',
          examYear: 2024,
          shiftLabel: 'Shift 1',
          sourceFile: 'sample.txt',
        }
      );
      assert.equal(parsed.length, 1);
      assert.equal(parsed[0]!.correctOptionIndex, 1);
      assert.equal(parsed[0]!.options[1], '30');

      // Verify English passage segregation (MIXED vs STANDALONE_ONLY vs PASSAGE_ONLY)
      assert.ok(
        stats.englishBreakdown.passageSets >= 4,
        `Expected >= 4 cohesive passage sets, got ${stats.englishBreakdown.passageSets}`
      );
      const standaloneEng = sscBankService.sampleSectionQuestions({
        section: 'ENGLISH',
        count: 25,
        englishFocus: 'STANDALONE_ONLY',
      });
      assert.equal(standaloneEng.length, 25);
      assert.ok(
        standaloneEng.every((q) => !q.passageId),
        'STANDALONE_ONLY must not draw passage questions'
      );

      const passageOnly = sscBankService.sampleSectionQuestions({
        section: 'ENGLISH',
        count: 5,
        englishFocus: 'PASSAGE_ONLY',
      });
      assert.equal(passageOnly.length, 5);
      const drawnPassageIds = new Set(passageOnly.map((q) => q.passageId));
      assert.equal(drawnPassageIds.size, 1, 'PASSAGE_ONLY must draw a single cohesive passage set');
      assert.ok(passageOnly[0]?.passageText && passageOnly[0]?.passagePrompt);

      const mixedEng = sscBankService.sampleSectionQuestions({
        section: 'ENGLISH',
        count: 25,
        englishFocus: 'MIXED',
      });
      assert.equal(mixedEng.length, 25);
      assert.ok(
        mixedEng.slice(0, 20).every((q) => !q.passageId),
        'Leading 20 MIXED English questions must be standalone grammar/vocab items'
      );
      const tailPassageIds = new Set(mixedEng.slice(20).map((q) => q.passageId));
      assert.equal(tailPassageIds.size, 1, 'Trailing 5 MIXED questions must belong to 1 passage set');
      assert.ok(Boolean(mixedEng[20]?.passageId));

      // Verify Question Bank listBankQuestions filtering by tier, section, englishFocus, search & pagination
      const tier2Comp = sscBankService.listBankQuestions({
        tier: 'TIER_2',
        section: 'COMPUTER',
        page: 1,
        limit: 10,
      });
      assert.ok(tier2Comp.total >= 20);
      assert.ok(tier2Comp.items.length <= 10);
      assert.ok(
        tier2Comp.items.every((q) => q.section === 'COMPUTER' && q.sourceTier === 'TIER_2')
      );

      const bankPassages = sscBankService.listBankQuestions({
        section: 'ENGLISH',
        englishFocus: 'PASSAGE_ONLY',
        page: 1,
        limit: 15,
      });
      assert.equal(bankPassages.total, stats.englishBreakdown.passageQuestions);
      assert.ok(bankPassages.items.every((q) => Boolean(q.passageId && q.passageText)));
    });

    await runCase('SSC auto-marking enforces Tier 1 (+2/-0.5), Tier 2 (+3/-1) & Violet-only trap', () => {
      const q1 = sscBankService.sampleSectionQuestions({ section: 'QUANT', count: 1 })[0]!;
      const q2 = sscBankService.sampleSectionQuestions({
        section: 'QUANT',
        count: 1,
        excludeIds: new Set([q1.id]),
      })[0]!;
      const q3 = sscBankService.sampleSectionQuestions({
        section: 'QUANT',
        count: 1,
        excludeIds: new Set([q1.id, q2.id]),
      })[0]!;
      const q4 = sscBankService.sampleSectionQuestions({
        section: 'QUANT',
        count: 1,
        excludeIds: new Set([q1.id, q2.id, q3.id]),
      })[0]!;

      const wrongIdx = (q2.correctOptionIndex + 1) % 4;
      const t1Score = scoreAttemptPaper({
        tier: 'TIER_1',
        sections: [
          {
            key: 'T1_QUANT',
            label: 'Quantitative Aptitude',
            section: 'QUANT',
            moduleName: 'Quant',
            marksPositive: 2,
            marksNegative: 0.5,
            sectionTimeSeconds: null,
            questionIds: [q1.id, q2.id, q3.id, q4.id],
          },
        ],
        responses: {
          [q1.id]: { selectedIdx: q1.correctOptionIndex, state: 'answered', timeSpentSec: 25 },
          [q2.id]: { selectedIdx: wrongIdx, state: 'answered', timeSpentSec: 10 },
          [q3.id]: { selectedIdx: q3.correctOptionIndex, state: 'answered_marked', timeSpentSec: 90 },
          [q4.id]: { selectedIdx: q4.correctOptionIndex, state: 'marked', timeSpentSec: 12 }, // NOT evaluated!
        },
        questionLookup: (id) => sscBankService.getQuestionById(id),
      });

      assert.equal(t1Score.correctCount, 2); // q1 + q3
      assert.equal(t1Score.wrongCount, 1); // q2
      assert.equal(t1Score.unattemptedCount, 1); // q4 violet-only excluded
      assert.equal(t1Score.positiveMarks, 4);
      assert.equal(t1Score.negativeMarks, 0.5);
      assert.equal(t1Score.netScore, 3.5);
      assert.equal(t1Score.scoredQuestions[1]!.speedTag, 'NEGATIVE_TRAP');
      assert.equal(t1Score.scoredQuestions[2]!.speedTag, 'SLOW');

      // Tier 2 Computer qualifying score isolated from Merit Max Marks
      const compQ = sscBankService.sampleSectionQuestions({ section: 'COMPUTER', count: 1 })[0]!;
      const t2Score = scoreAttemptPaper({
        tier: 'TIER_2',
        sections: [
          {
            key: 'T2_SEC1_MATH',
            label: 'Math',
            section: 'QUANT',
            moduleName: 'Sec 1',
            marksPositive: 3,
            marksNegative: 1,
            sectionTimeSeconds: 3600,
            questionIds: [q1.id],
          },
          {
            key: 'T2_SEC3_COMPUTER',
            label: 'Computer',
            section: 'COMPUTER',
            moduleName: 'Sec 3',
            marksPositive: 3,
            marksNegative: 1,
            sectionTimeSeconds: 900,
            qualifyingOnly: true,
            questionIds: [compQ.id],
          },
        ],
        responses: {
          [q1.id]: { selectedIdx: q1.correctOptionIndex, state: 'answered', timeSpentSec: 20 },
          [compQ.id]: { selectedIdx: compQ.correctOptionIndex, state: 'answered', timeSpentSec: 15 },
        },
        questionLookup: (id) => sscBankService.getQuestionById(id),
      });
      assert.equal(t2Score.netScore, 3);
      assert.equal(t2Score.maxMarks, 3);
      assert.equal(t2Score.computerQualifyingScore, 3);
      assert.equal(t2Score.computerQualifyingPassed, true);

      const destGood = evaluateDestTyping({
        referenceText: 'public digital portal verification audit trail records',
        typedText: 'public digital portal verification audit trail records',
        elapsedSeconds: 60,
        targetKeyDepressions: 40,
      });
      assert.equal(destGood.errorPct, 0);
      assert.equal(destGood.qualified, true);

      // Verify multi-format SSC PYQ export & AI LMS Study Material builder
      const sampleReview = {
        attempt: {
          id: 'att_1',
          tier: 'TIER_1',
          mode: 'RANDOM_FULL',
          title: 'SSC CGL Tier 1 Mock Test',
          status: 'COMPLETED',
          startedAt: new Date().toISOString(),
          submittedAt: new Date().toISOString(),
          durationSeconds: 3600,
          positiveMarks: 2,
          negativeMarks: 0.5,
          netScore: 1.5,
          maxMarks: 4,
          accuracyPct: 50,
          violationsCount: 0,
        },
        cutoffBenchmark: { examCycle: '2024', scaledCutoffMarks: 136.4, delta: -134.9 },
        sectionBreakdown: [],
        solutions: [
          {
            questionId: 'q1',
            section: 'QUANT',
            questionNo: 1,
            selectedIdx: 0,
            correctOptionIndex: 0,
            outcome: 'CORRECT',
            marksAwarded: 2,
            timeSpentSec: 18,
            speedTag: 'FAST_CORRECT',
            questionText: 'What is 15% of 200?',
            options: ['30', '20', '40', '50'],
            explanation: '0.15 * 200 = 30.',
            examYear: 2024,
            shiftLabel: 'Shift 1',
            topicTag: 'Percentage',
          },
          {
            questionId: 'q2',
            section: 'ENGLISH',
            questionNo: 2,
            selectedIdx: 1,
            correctOptionIndex: 2,
            outcome: 'WRONG',
            marksAwarded: -0.5,
            timeSpentSec: 12,
            speedTag: 'NEGATIVE_TRAP',
            questionText: 'Synonym of Avert',
            options: ['Invite', 'Assist', 'Prevent', 'Allow'],
            explanation: 'Avert means prevent or ward off.',
            examYear: 2024,
            shiftLabel: 'Shift 1',
            topicTag: 'Synonym',
          },
        ],
      };

      const mdOut = formatSscAssessmentDownload(sampleReview, 'md');
      assert.ok(mdOut.fileName.endsWith('.md') && mdOut.content.includes('What is 15% of 200?'));
      const csvOut = formatSscAssessmentDownload(sampleReview, 'csv');
      assert.ok(csvOut.fileName.endsWith('.csv') && csvOut.content.includes('"NEGATIVE_TRAP"'));
      const htmlOut = formatSscAssessmentDownload(sampleReview, 'html');
      assert.ok(htmlOut.content.includes('<!DOCTYPE html>') && htmlOut.content.includes('Synonym of Avert'));
      const txtOut = formatSscAssessmentDownload(sampleReview, 'txt');
      assert.ok(!txtOut.content.includes('###'));
      const jsonOut = formatSscAssessmentDownload(sampleReview, 'json');
      assert.equal(JSON.parse(jsonOut.content).attempt.id, 'att_1');

      const mistakesDoc = buildSscStudyMaterialContent(sampleReview, 'WRONG_AND_SKIPPED');
      assert.ok(!mistakesDoc.includes('What is 15% of 200?'), 'Mistake notebook excludes correct Q1');
      assert.ok(mistakesDoc.includes('Synonym of Avert'), 'Mistake notebook keeps wrong Q2');

      // Verify structured table normalization, broken table rejection & HTML <table> rendering
      const matchInput =
        'Match the columns.\n\nMineral\n\nReserves region\n\n(a)\n\nBauxite\n\n(i)\n\nLohardaga\n\n(b)\n\nMica\n\n(ii)\n\nBhilwara\n\n(c)\n\nCoal\n\n(iii)\n\nJharia';
      const matchTable = normalizeEmbeddedTables(matchInput);
      assert.ok(hasMarkdownTable(matchTable));
      assert.ok(matchTable.includes('| Mineral | Reserves region |'));
      assert.ok(matchTable.includes('| (a) Bauxite | (i) Lohardaga |'));

      const diInput =
        'The table given below shows the cost of two fruits in five different shops.\n\nFruits\nShops\nA\nB\nP\n75\n140\nQ\n120\n90\nWhat is the difference?';
      const diTable = normalizeEmbeddedTables(diInput);
      assert.ok(hasMarkdownTable(diTable));
      assert.ok(diTable.includes('| Shops | Fruit A | Fruit B |'));
      assert.ok(diTable.includes('| P | 75 | 140 |'));

      const seatingProse =
        'Six friends are sitting around a circular table facing the centre. Who sits opposite A?';
      assert.equal(normalizeEmbeddedTables(seatingProse), seatingProse);
      assert.equal(isBrokenTableOrMatchQuestion(seatingProse, seatingProse), false);
      assert.equal(
        isBrokenTableOrMatchQuestion(
          'Match List-I.\nList-I\nList-II\n(a)\nArjun Award\n(i)',
          'Match List-I.\nList-I\nList-II\n(a)\nArjun Award\n(i)'
        ),
        true
      );

      const tableExportHtml = formatSscAssessmentDownload(
        {
          ...sampleReview,
          solutions: [
            {
              ...sampleReview.solutions[0]!,
              questionText: diTable,
            },
          ],
        },
        'html'
      );
      assert.ok(
        tableExportHtml.content.includes('<table') &&
          tableExportHtml.content.includes('<th') &&
          tableExportHtml.content.includes('Fruit A'),
        'HTML export renders Markdown pipe tables as styled HTML <table> grids'
      );
      const renderedHtmlTable = renderQuestionTextAsHtml(matchTable, (v) => v);
      assert.ok(renderedHtmlTable.includes('<tbody>') && renderedHtmlTable.includes('Lohardaga'));
    });

    await runCase('GATE bank loads CSE/DA PYQs, draws 65Q mock & scores MCQ/MSQ/NAT accurately', () => {
      const qs = gateBankService.loadFromDisk();
      assert.ok(qs.length >= 1500, `Expected >=1500 GATE questions, got ${qs.length}`);
      const stats = gateBankService.getPoolStats();
      assert.ok(stats.byStream.CSE > 1000);
      assert.ok(stats.byStream.DA > 200);

      const cseMock = gateBankService.drawPaper({ stream: 'CSE', mode: 'FULL_MOCK' });
      assert.equal(cseMock.sections.length, 2);
      const totalCse = cseMock.sections.reduce((acc, s) => acc + s.questionIds.length, 0);
      assert.equal(totalCse, 65);
      assert.equal(cseMock.maxMarks, 100);

      const daMock = gateBankService.drawPaper({ stream: 'DA', mode: 'FULL_MOCK' });
      assert.ok(daMock.sections.reduce((acc, s) => acc + s.questionIds.length, 0) > 40);

      const qMcq2 = {
        id: 'g_mcq2',
        contentHash: 'h1',
        stream: 'CSE' as const,
        subject: 'Algorithms',
        topic: null,
        examYear: 2024,
        paperCode: 'CS-2024-S1',
        shiftLabel: null,
        questionType: 'MCQ' as const,
        marks: 2,
        negativeMarks: 0.6667,
        questionText: '2-mark wrong MCQ test',
        options: ['A', 'B', 'C', 'D'],
        correctOptionIndices: [1],
        natAnswerMin: null,
        natAnswerMax: null,
        natDisplayAnswer: null,
        explanation: 'B is right.',
        sourceTag: null,
      };
      const qMsq2 = {
        ...qMcq2,
        id: 'g_msq2',
        questionType: 'MSQ' as const,
        negativeMarks: 0,
        correctOptionIndices: [0, 2],
      };
      const qNat1 = {
        ...qMcq2,
        id: 'g_nat1',
        questionType: 'NAT' as const,
        marks: 1,
        negativeMarks: 0,
        options: [],
        correctOptionIndices: [],
        natAnswerMin: 0.24,
        natAnswerMax: 0.27,
        natDisplayAnswer: '0.24 to 0.27',
      };
      const map = new Map([
        [qMcq2.id, qMcq2],
        [qMsq2.id, qMsq2],
        [qNat1.id, qNat1],
      ]);
      const scored = scoreGateAttempt({
        sections: [{ key: 'CORE', label: 'Core', questionIds: [qMcq2.id, qMsq2.id, qNat1.id] }],
        responses: {
          [qMcq2.id]: { selectedIndices: [0], state: 'answered', timeSpentSec: 30 }, // wrong -2/3
          [qMsq2.id]: { selectedIndices: [0], state: 'answered', timeSpentSec: 40 }, // partial MSQ -> 0
          [qNat1.id]: { natAnswer: '0.25', state: 'answered_marked', timeSpentSec: 25 }, // in range -> +1
        },
        questionLookup: (id) => map.get(id),
      });
      assert.equal(scored.positiveMarks, 1);
      assert.equal(scored.negativeMarks, 0.67);
      assert.equal(scored.netScore, 0.33);
      assert.equal(scored.correctCount, 1);
      assert.equal(scored.wrongCount, 2);

      const gateHtml = formatGateAssessmentDownload(
        {
          attempt: {
            id: 'gate_att_1',
            stream: 'DA',
            mode: 'FULL_MOCK',
            title: 'GATE DA Test',
            status: 'COMPLETED',
            startedAt: new Date().toISOString(),
            submittedAt: new Date().toISOString(),
            durationSeconds: 10800,
            netScore: 42.5,
            maxMarks: 100,
            accuracyPct: 75,
            violationsCount: 0,
          },
          solutions: [
            {
              questionId: qNat1.id,
              sectionKey: 'CORE',
              subject: 'Probability & Statistics',
              topic: null,
              questionType: 'NAT',
              marks: 1,
              questionNo: 1,
              selectedIndices: [],
              natAnswer: '0.25',
              correctOptionIndices: [],
              natDisplayAnswer: '0.24 to 0.27',
              outcome: 'CORRECT',
              marksAwarded: 1,
              timeSpentSec: 25,
              speedTag: 'FAST_CORRECT',
              questionText: '| X | Y |\n| --- | --- |\n| 1 | 2 |',
              options: [],
              explanation: 'Bayes rule.',
              examYear: 2024,
              shiftLabel: 'GATE DA 2024',
            },
          ],
        },
        'html'
      );
      assert.ok(gateHtml.content.includes('<table') && gateHtml.content.includes('0.24 to 0.27'));
      const gateNotes = buildGateStudyMaterialContent(
        {
          attempt: {
            id: 'gate_att_1',
            stream: 'DA',
            mode: 'FULL_MOCK',
            title: 'GATE DA Test',
            status: 'COMPLETED',
            startedAt: new Date().toISOString(),
            submittedAt: new Date().toISOString(),
            durationSeconds: 10800,
            netScore: 42.5,
            maxMarks: 100,
            accuracyPct: 75,
            violationsCount: 0,
          },
          solutions: [],
        },
        'ALL'
      );
      assert.ok(gateNotes.includes('GATE Data Science & AI (DA)'));
    });

    await runCase('OpenAPI 1.7.0 exposes SSC & GATE endpoints and enforces auth guard', async () => {
      const docsJson = (await (await fetch(`${baseUrl}/api/docs.json`)).json()) as {
        info: { version: string };
        paths: Record<string, unknown>;
      };
      assert.equal(docsJson.info.version, '1.7.0');
      assert.ok('/api/ssc/dashboard' in docsJson.paths);
      assert.ok('/api/ssc/bank/questions' in docsJson.paths);
      assert.ok('/api/ssc/attempts/start' in docsJson.paths);
      assert.ok('/api/ssc/attempts/{attemptId}/export' in docsJson.paths);
      assert.ok('/api/ssc/attempts/{attemptId}/share-material' in docsJson.paths);
      assert.ok('/api/ssc/attempts/{attemptId}/violation' in docsJson.paths);
      assert.ok('/api/gate/dashboard' in docsJson.paths);
      assert.ok('/api/gate/bank/questions' in docsJson.paths);
      assert.ok('/api/gate/attempts/start' in docsJson.paths);

      const unauthSsc = await fetch(`${baseUrl}/api/ssc/dashboard`);
      assert.equal(unauthSsc.status, 401);
      const unauthGate = await fetch(`${baseUrl}/api/gate/dashboard`);
      assert.equal(unauthGate.status, 401);
    });
  } finally {
    (prisma.user as any).findUnique = origUserFindUnique;
    (prisma.user as any).create = origUserCreate;
    (prisma.user as any).upsert = origUserUpsert;
    (prisma.user as any).deleteMany = origUserDeleteMany;
    (prisma.course as any).findUnique = origCourseFindUnique;
    (prisma.course as any).findMany = origCourseFindMany;
    (prisma.enrollment as any).createMany = origEnrollmentCreateMany;
    (prisma as any).$queryRaw = origQueryRaw;
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\nAll ${passed} offline unit/contract tests passed.`);
}

main().catch((err) => {
  console.error('\nUnit test suite failed:', err);
  process.exit(1);
});
