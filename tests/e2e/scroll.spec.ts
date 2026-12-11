import { expect, test, type Page } from '@playwright/test';

const rootVar = (page: Page, name: string) =>
  page.evaluate((n) => Number(document.documentElement.style.getPropertyValue(n)) || 0, name);

test('scrubs the project diagram forward and backward while the card layout stays still', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('#lies');
  const rail = page.locator('.project-index ol');
  const seek = (fraction: number, target = card.locator('[data-project-signal]')) => target.evaluate((element, offset) => {
    const top = element.getBoundingClientRect().top + scrollY - innerHeight * offset;
    scrollTo({ top, behavior: 'instant' });
  }, fraction);
  const entry = () => card.evaluate(element => Number(element.style.getPropertyValue('--diagram-entry')));

  await seek(.83);
  await expect.poll(entry).toBeGreaterThan(.15);
  await expect.poll(entry).toBeLessThan(.35);
  await seek(.6);
  await expect.poll(entry).toBeGreaterThan(.65);
  await seek(.83);
  await expect.poll(entry).toBeLessThan(.35);

  await seek(.23, card);
  await expect(card).toHaveAttribute('data-current', '');
  await expect(page.getByRole('link', { name: 'L.I.E.S.', exact: true })).toHaveAttribute('aria-current', 'location');
  await expect.poll(() => rail.evaluate(element => Number(element.style.getPropertyValue('--work-rail-progress')))).toBeGreaterThan(.3);
  await expect(card).toHaveCSS('filter', 'none');
  await expect(card).toHaveCSS('translate', 'none');
});

test('exposes per-section progress that advances while scrolling through a section', async ({ page }) => {
  await page.goto('/');
  const progress = () =>
    page.evaluate(() => Number(document.querySelector<HTMLElement>('#about')!.style.getPropertyValue('--section-progress')));

  const jump = (y: number) => page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
  const aboutTop = await page.evaluate(() => document.querySelector<HTMLElement>('#about')!.offsetTop);

  await jump(aboutTop);
  await page.waitForTimeout(250);
  const atTop = await progress();

  await jump(aboutTop + 360);
  await page.waitForTimeout(250);
  const later = await progress();

  expect(atTop).toBeGreaterThanOrEqual(0);
  expect(later).toBeLessThanOrEqual(1);
  expect(later).toBeGreaterThan(atTop);
});

test('reports scroll velocity while scrolling and settles back to zero', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).peakVelocity = 0;
    const sample = () => {
      const v = Math.abs(Number(document.documentElement.style.getPropertyValue('--scroll-velocity')) || 0);
      (window as any).peakVelocity = Math.max((window as any).peakVelocity, v);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.goto('/');
  await page.mouse.wheel(0, 900);
  await expect.poll(() => page.evaluate(() => (window as any).peakVelocity), { timeout: 3000 }).toBeGreaterThan(0.05);
  await expect.poll(() => rootVar(page, '--scroll-velocity').then(Math.abs), { timeout: 4000 }).toBeLessThan(0.02);
});

test('marks below-the-fold content revealed only after it scrolls into view, in stagger order', async ({ page }) => {
  await page.goto('/');
  const modules = page.locator('.stack-module');
  await expect(modules.first()).not.toHaveAttribute('data-revealed', '');

  await page.evaluate(() => document.querySelector('.stack-modules')!.scrollIntoView({ block: 'center' }));
  await expect(modules.first()).toHaveAttribute('data-revealed', '');
  await expect(modules.last()).toHaveAttribute('data-revealed', '');

  const delays = await modules.evaluateAll((els) => els.map((el) => Number((el as HTMLElement).style.getPropertyValue('--reveal-index'))));
  expect(delays).toEqual([0, 1, 2, 3]);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('keeps content revealed and reports no scroll velocity', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.stack-module').first()).toHaveAttribute('data-revealed', '');
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(400);
    expect(await rootVar(page, '--scroll-velocity')).toBe(0);
    await expect(page.locator('#tradingbot')).toHaveCSS('animation-name', 'none');
  });
});
