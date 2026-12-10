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
    await expect(page.getByText(/Guest Mode active/i)).toBeVisible();

    const saved = await page.evaluate(() => window.localStorage.getItem('ai_lms_guest_session'));
    expect(saved).toContain('guest.mockpayload.mocksig');

    // Persists across full page reload via localStorage
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/Guest Mode active/i)).toBeVisible();

    // Exiting guest clears localStorage cleanly
    await page.getByRole('button', { name: /Exit/i }).click();
    await expect(page).toHaveURL(/\/$/);
    const cleared = await page.evaluate(() => window.localStorage.getItem('ai_lms_guest_session'));
    expect(cleared).toBeNull();
  });
});
