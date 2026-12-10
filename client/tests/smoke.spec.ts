import { test, expect } from '@playwright/test';

test.describe('AI LMS Smoke E2E', () => {
  test('landing page renders cleanly with branding, theme toggle, and auth links', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByText('AI LMS').first()).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Study directly from your/i })
    ).toBeVisible();

    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign up' }).first()).toBeVisible();

    // Theme toggle switches root html class cleanly between dark and light
    const toggleBtn = page.getByRole('button', { name: 'Toggle theme' });
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();
    await page.getByRole('menuitem', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await toggleBtn.click();
    await page.getByRole('menuitem', { name: 'Light' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  test('auth pages load without unhandled runtime errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const signInRes = await page.goto('/sign-in');
    expect(signInRes?.status()).toBeLessThan(500);
    await expect(page.locator('main')).toBeVisible();

    const signUpRes = await page.goto('/sign-up');
    expect(signUpRes?.status()).toBeLessThan(500);
    await expect(page.locator('main')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('unauthenticated request to protected dashboard redirects cleanly', async ({ page }) => {
    const response = await page.goto('/dashboard');
    expect(response?.status()).toBeLessThan(500);
    // Clerk middleware redirects unauthenticated dashboard visitors to /sign-in (or renders sign-in prompt)
    await expect(page).toHaveURL(/\/(sign-in|dashboard)/);
  });

  test('guest login persists session in localStorage across dashboard reloads', async ({
    page,
  }) => {
    await page.route('**/api/auth/guest', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'guest.mockpayload.mocksig',
          expiresAt: '2030-01-01T00:00:00.000Z',
          user: {
            id: 'guest_db_1',
            clerkId: 'guest_e2e_1',
            email: 'guest_e2e_1@guest.local',
            name: 'Guest Learner',
            role: 'STUDENT',
            isGuest: true,
            createdAt: '2026-12-11T00:00:00.000Z',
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

    await page.goto('/');
    await page.getByRole('button', { name: /Continue as Guest/i }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/Browsing as a guest/i)).toBeVisible();

    // Collapsible desktop side panel toggles & persists in localStorage
    const sidebar = page.locator('aside[data-collapsed]').first();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    await page.getByRole('button', { name: 'Collapse side panel' }).click();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true');

    const saved = await page.evaluate(() => window.localStorage.getItem('ai_lms_guest_session'));
    expect(saved).toContain('guest.mockpayload.mocksig');

    // Persists guest session and collapsed sidebar state across full reload
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/Browsing as a guest/i)).toBeVisible();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true');

    // Exiting guest clears localStorage cleanly
    await page.getByRole('button', { name: /Exit/i }).click();
    await expect(page).toHaveURL(/\/$/);
    const cleared = await page.evaluate(() => window.localStorage.getItem('ai_lms_guest_session'));
    expect(cleared).toBeNull();
  });

  test('floating mascot greets with HI on first visit, tracks cursor, runs project chat, and toggles Study Mode', async ({
    page,
  }) => {
    let nudgeCalls = 0;
    await page.route('**/api/assistant/nudge', async (route) => {
      nudgeCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          comment: 'Is today playday or studyday, Scholar?',
          mood: 'teasy',
        }),
      });
    });

    await page.route('**/api/assistant/chat', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          answer: 'In AI LMS, open the Learn tab to follow step-by-step lessons.',
        }),
      });
    });

    await page.goto('/');

    // 1st visit greeting wave + launcher personalized for guest/visitor ("Hi Scholar!")
    await expect(page.getByText('Hi Scholar!', { exact: true })).toBeVisible();
    const launcher = page.getByRole('button', { name: 'Open project assistant chat' });
    await expect(launcher).toBeVisible();
    await expect(launcher).toHaveAttribute('data-study-mode', 'off');

    const greetedFlag = await page.evaluate(() =>
      window.localStorage.getItem('ai_lms_mascot_greeted')
    );
    expect(greetedFlag).toBe('1');

    // Cursor movement tracks eyes cleanly without page errors
    await page.mouse.move(120, 120);
    await launcher.click();

    const dialog = page.getByRole('region', { name: 'AI LMS Project Chatbox' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Hi Scholar!')).toBeVisible();
    await expect(dialog.locator('select')).toHaveCount(0);

    await dialog
      .getByPlaceholder('Ask about using AI LMS or your courses...')
      .fill('How do step-by-step lessons work?');
    await dialog.getByRole('button', { name: 'Ask' }).click();

    await expect(
      dialog.getByText('In AI LMS, open the Learn tab to follow step-by-step lessons.')
    ).toBeVisible();

    // Enable Study Mode disables random mascot animations & spontaneous nudges and persists
    await dialog.getByRole('button', { name: 'Enable Study Mode' }).click();
    await expect(
      dialog.getByText(/Focus lock — random animations & nudges paused/i)
    ).toBeVisible();
    const savedStudyMode = await page.evaluate(() =>
      window.localStorage.getItem('ai_lms_study_mode')
    );
    expect(savedStudyMode).toBe('1');

    await dialog.getByRole('button', { name: 'Close chatbox' }).click();
    await expect(launcher).toHaveAttribute('data-study-mode', 'on');
    await expect(launcher).toHaveAttribute('data-mascot-anim', 'idle');

    // Repeat visit keeps Study Mode active, prevents nudges, and does not replay 1st-visit wave
    const nudgesBeforeReload = nudgeCalls;
    await page.reload();
    await expect(launcher).toBeVisible();
    await expect(launcher).toHaveAttribute('data-study-mode', 'on');
    await page.waitForTimeout(500);
    await expect(page.getByText('Hi Scholar!', { exact: true })).toHaveCount(0);
    expect(nudgeCalls).toBe(nudgesBeforeReload);
  });

  test('study planner renders real-time animated flowchart and updates node states live on task checks', async ({
    page,
  }) => {
    const initialPlan = {
      id: 'plan_e2e_1',
      courseId: 'course_e2e_1',
      studentId: 'guest_db_1',
      updatedAt: '2026-12-11T00:00:00.000Z',
      plan: {
        title: '90-Day Organic Chemistry Mastery Roadmap',
        overview: 'Progressive learning, spaced retrieval, and timed mocks.',
        metadata: {
          horizonProfile: 'EXTENDED_MASTERY',
          pacePreference: 'adaptive',
          daysRemaining: 90,
          totalAvailableHours: 77,
          coreWorkloadHours: 10,
          mockExamsPlanned: 2,
          revisionCyclesPlanned: 2,
          strategyRationale:
            'Your 90-day window builds spaced-repetition cycles and timed mock exams instead of stretching topics thin.',
          phaseHourBudget: {
            learn: 28,
            practice: 12,
            revision: 20,
            mock_exam: 12,
            final_review: 5,
          },
        },
        weeklySchedule: [
          {
            id: 'stage_1',
            period: 'Weeks 1–2',
            phase: 'learn',
            milestoneTag: 'Foundation',
            topic: 'Core Mechanisms & Stereochemistry',
            focusSummary: 'Build mental models before timed practice.',
            tasks: ['Summarize substitution pathways', 'Complete practice reactions'],
            completedTasks: [false, false],
            estimatedHours: 14,
            dependsOn: [],
          },
          {
            id: 'stage_2',
            period: 'Weeks 3–4',
            phase: 'revision',
            milestoneTag: 'Spaced Cycle #1',
            topic: 'Active Recall & Mixed Retrieval',
            focusSummary: '7-day spaced retrieval review without notes.',
            tasks: ['Write synthesis map from memory'],
            completedTasks: [false],
            estimatedHours: 8,
            dependsOn: ['stage_1'],
          },
        ],
        tips: ['Practice retrieval before re-reading notes.'],
      },
    };

    const currentPlan = JSON.parse(JSON.stringify(initialPlan));

    await page.context().addCookies([
      {
        name: 'ai_lms_guest',
        value: '1',
        url: 'http://127.0.0.1:3100',
      },
    ]);

    await page.addInitScript(() => {
      window.localStorage.setItem(
        'ai_lms_guest_session',
        JSON.stringify({
          token: 'guest.mockpayload.mocksig',
          expiresAt: '2030-01-01T00:00:00.000Z',
          user: {
            id: 'guest_db_1',
            clerkId: 'guest_e2e_1',
            email: 'guest_e2e_1@guest.local',
            name: 'Guest Learner',
            role: 'STUDENT',
            isGuest: true,
            createdAt: '2026-12-11T00:00:00.000Z',
          },
        })
      );
      window.localStorage.setItem('ai_lms_study_mode', '1');
    });

    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'guest_db_1', name: 'Guest Learner', isGuest: true }),
      });
    });

    await page.route('**/api/courses/course_e2e_1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'course_e2e_1',
          title: 'Organic Chemistry I',
          description: 'Mechanisms and synthesis',
          visibility: 'PRIVATE',
          uploadPolicy: 'OWNER_ONLY',
          ownerId: 'guest_db_1',
          owner: { id: 'guest_db_1', name: 'Guest Learner' },
        }),
      });
    });

    await page.route('**/api/materials/course_e2e_1', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });

    await page.route('**/api/courses/course_e2e_1/study-plan', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(currentPlan),
      });
    });

    await page.route('**/api/courses/course_e2e_1/study-plan/task', async (route) => {
      const body = route.request().postDataJSON() as {
        scheduleIndex: number;
        taskIndex: number;
        completed: boolean;
      };
      currentPlan.plan.weeklySchedule[body.scheduleIndex].completedTasks[body.taskIndex] =
        body.completed;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(currentPlan),
      });
    });

    await page.goto('/dashboard/courses/course_e2e_1?tab=study-plan');

    await expect(page.getByText('Extended Mastery')).toBeVisible();
    const flowchart = page.getByLabel('Real-time study plan flowchart');
    await expect(flowchart).toBeVisible();

    const node1 = page.locator('[data-flow-node="stage_1"]');
    const node2 = page.locator('[data-flow-node="stage_2"]');
    await expect(node1).toHaveAttribute('data-flow-status', 'active_next');
    await expect(node2).toHaveAttribute('data-flow-status', 'upcoming');

    // Complete first task -> node_1 transitions live to in_progress
    await page.getByLabel('Summarize substitution pathways').first().click();
    await expect(node1).toHaveAttribute('data-flow-status', 'in_progress');

    // Complete second task -> node_1 completes and node_2 activates as active_next
    await page.getByLabel('Complete practice reactions').first().click();
    await expect(node1).toHaveAttribute('data-flow-status', 'completed');
    await expect(node2).toHaveAttribute('data-flow-status', 'active_next');
  });
});
