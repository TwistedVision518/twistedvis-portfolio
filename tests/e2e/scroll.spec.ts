import { expect, test, type Page } from '@playwright/test';

const rootVar = (page: Page, name: string) =>
  page.evaluate((n) => Number(document.documentElement.style.getPropertyValue(n)) || 0, name);

test.describe('pinned work plates', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('pins a project while scrolling assembles its diagram and advances the stage readout', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#work-list')).toHaveAttribute('data-pin', '');

    const card = page.locator('#lies');
    const pin = card.locator('.work-pin');
    const geometry = () => card.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const inner = element.querySelector('.work-pin')!;
      const style = getComputedStyle(element);
      const padTop = parseFloat(style.paddingTop);
      const runway = box.height - padTop - parseFloat(style.paddingBottom) - inner.getBoundingClientRect().height;
      const pinTop = parseFloat(getComputedStyle(inner).top);
      return { engage: box.top + scrollY + padTop - pinTop, runway, top: box.top + scrollY };
    });
    const { engage, runway, top } = await geometry();
    const sample = async (scroll: number) => {
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), scroll);
      await page.waitForTimeout(150);
      return {
        pinTop: Math.round(await pin.evaluate((element) => element.getBoundingClientRect().top)),
        entry: await card.evaluate((element) => Number(element.style.getPropertyValue('--diagram-entry'))),
        readout: await card.locator('.work-readout').textContent(),
      };
    };

    expect(runway).toBeGreaterThan(200);
    const before = await sample(top - 420);
    const early = await sample(engage + runway * .1);
    const late = await sample(engage + runway * .9);

    expect(before.entry).toBeLessThan(.05);
    expect(Math.abs(late.pinTop - early.pinTop)).toBeLessThanOrEqual(2);
    expect(late.entry).toBeGreaterThan(early.entry + .4);
    expect(early.readout).toContain('01 / 03');
    expect(late.readout).toContain('03 / 03');

    const rewound = await sample(engage + runway * .1);
    expect(rewound.entry).toBeLessThan(late.entry - .4);
  });

  test('keeps the active project and rail in sync while pinned', async ({ page }) => {
    await page.goto('/');
    const card = page.locator('#lies');
    await card.evaluate((element) => scrollTo({ top: element.getBoundingClientRect().top + scrollY + 160, behavior: 'instant' }));
    await expect(card).toHaveAttribute('data-current', '');
    await expect(page.getByRole('link', { name: 'L.I.E.S.', exact: true })).toHaveAttribute('aria-current', 'location');
    await expect(card).toHaveCSS('translate', 'none');
  });

  test('stays unpinned on narrow screens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('#work-list')).not.toHaveAttribute('data-pin', '');
    await expect(page.locator('#lies .work-pin')).toHaveCSS('position', 'static');
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });
    test('does not pin or scrub', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#work-list')).not.toHaveAttribute('data-pin', '');
      await expect(page.locator('#lies .work-pin')).toHaveCSS('position', 'static');
    });
  });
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
