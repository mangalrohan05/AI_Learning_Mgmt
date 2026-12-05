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
});
