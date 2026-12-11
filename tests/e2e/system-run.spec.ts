import { expect, test } from '@playwright/test';

test.describe('System Run', () => {
  test('starts with an observable run and exposes all stages', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/');
    await expect(page.getByText('Interactive system trace', { exact: true })).toBeVisible();
    await expect(page.locator('.device-readout strong')).toHaveText('Project Aerodactyl');
    await expect(page.getByRole('button', { name: /Select / })).toHaveCount(8);
    await expect(page.locator('.device-readout > span')).toHaveText('source / project');
    await expect(page.locator('.device-readout > span')).toHaveText('device tree', { timeout: 8000 });
    expect(pageErrors).toEqual([]);
  });

  test('pauses on stage selection and exposes its evidence link', async ({ page }) => {
    await page.goto('/');
    const securityStage = page.getByRole('button', { name: 'Select security: L.I.E.S.' });
    await securityStage.focus();
    await expect(securityStage).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.locator('.device-live')).toHaveText(/paused/);
    await expect(page.locator('.device-readout strong')).toHaveText('L.I.E.S.');
    await expect(page.locator('.device-readout a')).toHaveAttribute('href', 'https://github.com/TwistedVision518/L.I.E.S');
    await expect(securityStage).toHaveAttribute('aria-current', 'step');
  });

  test('replay resets to the source stage and resumes the run', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Select maintainer signal: systems with personality' }).click();
    await page.getByRole('button', { name: 'Replay system run' }).click();

    await expect(page.locator('.device-readout strong')).toHaveText('Project Aerodactyl');
    await expect(page.locator('.trace-count')).toHaveText(/01 \/ 08/);
    await expect(page.locator('.device-live')).toHaveText(/playing/);
  });

  test('keeps the reduced-motion mobile layout usable', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    await expect(page.getByText('Interactive system trace', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play system run', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test('scrubs directly with a drag and supports native keyboard controls', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const slider = page.getByRole('slider', { name: 'Scrub the signal' });
    const bounds = await slider.boundingBox();
    if (!bounds) throw new Error('The signal scrubber is hidden');
    const initialHeight = await page.locator('.hero-device').evaluate((panel) => panel.offsetHeight);
    const centerY = bounds.y + bounds.height / 2;
    await page.mouse.move(bounds.x + 8, centerY);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width - 8, centerY, { steps: 12 });
    await page.mouse.up();

    await expect(slider).toHaveValue('8');
    expect(await page.locator('.hero-device').evaluate((panel) => panel.offsetHeight)).toBe(initialHeight);
    await expect(page.locator('.device-live')).toHaveText(/paused/);
    await expect(page.locator('.trace-dial-node').last()).toHaveAttribute('data-active', '');
    await slider.press('ArrowLeft');
    await expect(slider).toHaveAttribute('aria-valuetext', '7 of 8, release');
    await expect(page.locator('.device-readout a')).toHaveAttribute('href', 'https://project-aerodactyl.netlify.app');
  });

  test('opens the matching stage from a hardware marker', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const marker = page.locator('[data-dial-node]').nth(3);
    await marker.click();

    await expect(marker).toHaveAttribute('data-active', '');
    await expect(page.getByRole('slider')).toHaveValue('4');
    await expect(page.locator('.device-readout strong')).toHaveText('UDFPS behavior');
  });

  test('exposes a printable résumé route', async ({ page }) => {
    await page.goto('/resume');

    await expect(page.getByRole('heading', { name: /Custom ROM maintainer/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'print / save PDF ↗' })).toBeVisible();
    await expect(page.getByText('Project Aerodactyl', { exact: true })).toBeVisible();
  });
});
