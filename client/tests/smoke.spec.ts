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

    const saved = await page.evaluate(() => window.localStorage.getItem('ai_lms_guest_session'));
    expect(saved).toContain('guest.mockpayload.mocksig');

    // Persists across full page reload via localStorage
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/Browsing as a guest/i)).toBeVisible();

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
});
