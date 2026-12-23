import { test, expect } from '@playwright/test';

test.describe('SSC CGL Prep Module E2E', () => {
  test('sidebar navigation, dashboard UR cutoff, 2-step guidelines, CBT interactions, and 2-warning auto-submit work end-to-end', async ({
    page,
  }) => {
    const mockQuestions = [
      {
        id: 'sscq_demo_1',
        section: 'REASONING',
        examYear: 2024,
        shiftLabel: 'Shift 1',
        questionText: 'Find next number: 5, 11, 23, 47, ?',
        options: ['94', '95', '96', '97'],
        topicTag: 'Number Series',
      },
      {
        id: 'sscq_demo_2',
        section: 'QUANT',
        examYear: 2024,
        shiftLabel: 'Shift 1',
        questionText: 'If a + 1/a = 5, find a^2 + 1/a^2.',
        options: ['21', '23', '25', '27'],
        topicTag: 'Algebra',
      },
      {
        id: 'sscq_demo_3',
        section: 'ENGLISH',
        examYear: 2024,
        shiftLabel: 'Shift 2',
        questionText: 'Choose SYNONYM of PRUDENT:',
        options: ['Reckless', 'Wise', 'Hasty', 'Dull'],
        topicTag: 'Synonyms',
      },
    ];

    let violationCounter = 0;

    // Mock guest auth + progress + SSC endpoints
    await page.route('**/api/auth/guest', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'guest.ssc_e2e.sig',
          expiresAt: '2030-01-01T00:00:00.000Z',
          user: {
            id: 'u_ssc_1',
            clerkId: 'guest_ssc_e2e',
            email: 'guest_ssc@guest.local',
            name: 'Guest Aspirant',
            role: 'STUDENT',
            isGuest: true,
            createdAt: '2026-12-24T00:00:00.000Z',
          },
        }),
      });
    });

    await page.route('**/api/progress', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          counts: { courses: 0, materialsUploaded: 0, quizzesAttempted: 0, assignmentsEvaluated: 0 },
          averageQuizScore: 0,
          recentScores: [],
          recentCourses: [],
          courseProgress: [],
        }),
      });
    });

    await page.route('**/api/ssc/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          poolStats: {
            totalQuestions: 150,
            bySection: {
              REASONING: 30,
              GENERAL_AWARENESS: 25,
              QUANT: 30,
              ENGLISH: 45,
              COMPUTER: 20,
            },
            bySourceTier: { TIER_1: 80, TIER_2: 70 },
            tier1TargetCount: 100,
            tier2TargetCount: 150,
            tier1Ready: true,
            tier2Ready: true,
            isStarterBank: true,
          },
          cutoffs: {
            tier1Latest: {
              id: 'cut_t1',
              examCycle: 'SSC CGL 2025',
              tier: 'TIER_1',
              category: 'UR',
              postGroup: 'All Other Posts (General)',
              cutoffMarks: 136.4,
              maxMarks: 200,
              notes: 'Official normalized UR cutoff.',
              sourceLabel: 'SSC Official Portal (ssc.gov.in)',
              sourceUrl: 'https://ssc.gov.in/portal/results',
              isLatest: true,
              fetchedAt: '2026-12-24T00:00:00.000Z',
            },
            tier2Latest: {
              id: 'cut_t2',
              examCycle: 'SSC CGL 2025',
              tier: 'TIER_2',
              category: 'UR',
              postGroup: 'Paper-I Merit Baseline',
              cutoffMarks: 319.0,
              maxMarks: 390,
              notes: 'Official Paper-I UR closing score.',
              sourceLabel: 'SSC Official Portal',
              sourceUrl: 'https://ssc.gov.in/portal/results',
              isLatest: true,
              fetchedAt: '2026-12-24T00:00:00.000Z',
            },
            all: [
              {
                id: 'cut_t1',
                examCycle: 'SSC CGL 2025',
                tier: 'TIER_1',
                category: 'UR',
                postGroup: 'All Other Posts (General)',
                cutoffMarks: 136.4,
                maxMarks: 200,
                notes: 'Official UR cutoff.',
                sourceLabel: 'ssc.gov.in',
                sourceUrl: 'https://ssc.gov.in',
                isLatest: true,
                fetchedAt: '2026-12-24T00:00:00.000Z',
              },
            ],
            stale: false,
          },
          activeAttempt: null,
          summary: {
            totalAttempts: 1,
            tier1AttemptsCount: 1,
            tier2AttemptsCount: 0,
            tier1AvgScore: 142.5,
            tier2AvgScore: null,
            tier1BestScore: 142.5,
            tier2BestScore: null,
            avgAccuracyPct: 86.4,
            tier1DeltaVsCutoff: 6.1,
            tier2DeltaVsCutoff: null,
          },
          tier1TrendChart: [
            { label: '#1', title: 'Tier 1 #1', score: 142.5, cutoff: 136.4, date: '2026-12-23T00:00:00.000Z' },
          ],
          sectionAccuracy: [
            { section: 'REASONING', label: 'Reasoning', attempted: 25, correct: 22, accuracyPct: 88 },
            { section: 'QUANT', label: 'Quant', attempted: 25, correct: 21, accuracyPct: 84 },
          ],
          recentAttempts: [],
        }),
      });
    });

    const examPayload = {
      attempt: {
        id: 'att_ssc_1',
        tier: 'TIER_1',
        mode: 'RANDOM_FULL',
        targetSection: null,
        title: 'SSC CGL Tier 1 Random Mock',
        status: 'IN_PROGRESS',
        startedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        serverRemainingMs: 3600_000,
        durationSeconds: 3600,
        maxMarks: 6,
        violationsCount: 0,
        maxWarnings: 2,
        violationLog: [],
      },
      sections: [
        {
          key: 'T1_REASONING',
          label: 'Reasoning & GI',
          section: 'REASONING',
          moduleName: 'Part A',
          marksPositive: 2,
          marksNegative: 0.5,
          sectionTimeSeconds: null,
          questionIds: ['sscq_demo_1', 'sscq_demo_2', 'sscq_demo_3'],
        },
      ],
      questionsById: {
        sscq_demo_1: mockQuestions[0],
        sscq_demo_2: mockQuestions[1],
        sscq_demo_3: mockQuestions[2],
      },
      sectionState: {},
      responses: {},
    };

    const reviewPayload = {
      attempt: {
        id: 'att_ssc_1',
        tier: 'TIER_1',
        mode: 'RANDOM_FULL',
        title: 'SSC CGL Tier 1 Random Mock',
        status: 'AUTO_SUBMITTED_CHEAT',
        startedAt: new Date().toISOString(),
        submittedAt: new Date().toISOString(),
        durationSeconds: 3600,
        positiveMarks: 2,
        negativeMarks: 0,
        netScore: 2,
        maxMarks: 6,
        accuracyPct: 100,
        correctCount: 1,
        wrongCount: 0,
        unattemptedCount: 2,
        violationsCount: 3,
        violationLog: [
          { type: 'TAB_SWITCH', at: new Date().toISOString(), strike: 1 },
          { type: 'TAB_SWITCH', at: new Date().toISOString(), strike: 2 },
          { type: 'TAB_SWITCH', at: new Date().toISOString(), strike: 3 },
        ],
      },
      cutoffBenchmark: {
        id: 'cut_t1',
        examCycle: 'SSC CGL 2025',
        tier: 'TIER_1',
        category: 'UR',
        postGroup: 'All Other Posts',
        cutoffMarks: 136.4,
        maxMarks: 200,
        notes: null,
        sourceLabel: 'ssc.gov.in',
        sourceUrl: 'https://ssc.gov.in',
        isLatest: true,
        fetchedAt: new Date().toISOString(),
        scaledCutoffMarks: 4.09,
        delta: -2.09,
      },
      sectionBreakdown: [
        {
          key: 'T1_REASONING',
          label: 'Reasoning & GI',
          section: 'REASONING',
          totalQuestions: 3,
          correct: 1,
          wrong: 0,
          unattempted: 2,
          positiveMarks: 2,
          negativeMarks: 0,
          netMarks: 2,
          maxMarks: 6,
          accuracyPct: 100,
        },
      ],
      solutions: [
        {
          questionId: 'sscq_demo_1',
          sectionKey: 'T1_REASONING',
          section: 'REASONING',
          questionNo: 1,
          selectedIdx: 1,
          correctOptionIndex: 1,
          paletteState: 'answered',
          isEvaluated: true,
          outcome: 'CORRECT',
          marksAwarded: 2,
          timeSpentSec: 12,
          speedTag: 'FAST_CORRECT',
          questionText: mockQuestions[0]!.questionText,
          options: mockQuestions[0]!.options,
          explanation: 'Multiply by 2 and add 1: 47 * 2 + 1 = 95.',
          examYear: 2024,
          shiftLabel: 'Shift 1',
          topicTag: 'Number Series',
        },
      ],
      timeInsights: { fastCorrectCount: 1, slowCount: 0, negativeTrapCount: 0 },
    };

    await page.route('**/api/ssc/attempts/start', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(examPayload),
      });
    });

    await page.route('**/api/ssc/attempts/att_ssc_1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ expiredAndSubmitted: false, ...examPayload }),
      });
    });

    await page.route('**/api/ssc/attempts/att_ssc_1/answer', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.route('**/api/ssc/attempts/att_ssc_1/violation', async (route) => {
      violationCounter += 1;
      if (violationCounter <= 2) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            autoSubmitted: false,
            violationsCount: violationCounter,
            warningsRemaining: 2 - violationCounter,
            maxWarnings: 2,
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            autoSubmitted: true,
            violationsCount: 3,
            maxWarnings: 2,
            attempt: reviewPayload,
          }),
        });
      }
    });

    await page.route('**/api/ssc/attempts/att_ssc_1/review', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(reviewPayload),
      });
    });

    // 1. Enter via Guest Login and click SSC CGL Prep in sidebar
    await page.goto('/');
    await page.getByRole('button', { name: /Continue as Guest/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByRole('link', { name: 'SSC CGL Prep' }).first().click();
    await expect(page).toHaveURL(/\/dashboard\/ssc-cgl$/);
    await expect(page.getByText('Indexed Question Pool: 150 Qs')).toBeVisible();
    await expect(page.getByText(/Tier 1 Avg Score \(vs UR 136\.4\)/)).toBeVisible();

    // 2. Verify Tier 1 and Tier 2 tabs & launch Tier 1 mock
    await page.getByTestId('ssc-tier2-tab').click();
    await expect(page.getByTestId('ssc-start-tier2-btn')).toBeVisible();
    await expect(page.getByTestId('ssc-start-dest-btn')).toBeVisible();

    await page.getByTestId('ssc-tier1-tab').click();
    await page.getByTestId('ssc-start-tier1-btn').click();

    // 3. Complete 2-step Pre-Test Instructions & Candidate Declaration
    await expect(page).toHaveURL(/\/dashboard\/ssc-cgl\/exam\/launch/);
    await page.getByRole('button', { name: /Next: Exam Pattern/i }).click();
    await page.getByTestId('ssc-declaration-checkbox').check();
    await page.getByTestId('ssc-begin-test-btn').click();

    // 4. Inside active CBT Terminal: verify timer, palette & chatbot suppression
    await expect(page).toHaveURL(/\/dashboard\/ssc-cgl\/exam\/att_ssc_1/);
    await expect(page.getByTestId('ssc-cbt-terminal')).toBeVisible();
    await expect(page.getByTestId('ssc-exam-timer')).toBeVisible();
    await expect(page.getByLabel('Open project assistant chat')).toHaveCount(0);

    // Answer Q1 with option (B) and click Save & Next -> advances to Q2
    await page.getByTestId('ssc-option-1').click();
    await page.getByTestId('ssc-save-next-btn').click();
    await expect(page.getByText('Question No. 2')).toBeVisible();

    // Mark Q2 for review without selecting an option (Violet only)
    await page.getByTestId('ssc-mark-review-btn').click();
    await expect(page.getByText('Question No. 3')).toBeVisible();

    // 5. Simulate 2 tab-switch warnings then 3rd strike auto-submit (>1.3s spacing bypasses debounce)
    const fireVisibilityHide = () =>
      page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });

    await fireVisibilityHide();
    await expect(page.getByTestId('ssc-proctor-warning-modal')).toBeVisible();
    await expect(page.getByText('Proctoring Warning 1 of 2')).toBeVisible();
    await page.getByRole('button', { name: /Return to Fullscreen Exam/i }).click();

    await page.waitForTimeout(1350);
    await fireVisibilityHide();
    await expect(page.getByText('Proctoring Warning 2 of 2')).toBeVisible();
    await page.getByRole('button', { name: /Return to Fullscreen Exam/i }).click();

    await page.waitForTimeout(1350);
    await fireVisibilityHide();

    // 6. Verify automatic redirect to Review & Scorecard page with Violation Audit
    await expect(page).toHaveURL(/\/dashboard\/ssc-cgl\/review\/att_ssc_1/);
    await expect(page.getByTestId('ssc-review-view')).toBeVisible();
    await expect(page.getByText(/Exceeded 2 Proctoring Warnings/)).toBeVisible();
    await expect(page.getByText('Strike #3: TAB SWITCH')).toBeVisible();
    await expect(page.getByText(/Multiply by 2 and add 1/)).toBeVisible();
  });
});
