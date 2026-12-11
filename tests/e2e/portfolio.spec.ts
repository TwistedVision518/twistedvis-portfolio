import { expect, test } from '@playwright/test';

test('tracks the contact section and copies the visible address', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#contact');

  await expect(page.locator('.site-header nav a[href="#contact"]')).toHaveAttribute('aria-current', 'location');
  await expect(page.locator('[data-rail-stop="contact"]')).toHaveAttribute('data-current', '');
  await page.getByRole('button', { name: 'Copy email address' }).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Email address copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pranavpraveen0@gmail.com');
});

test('filters projects and opens a matching case study by keyboard', async ({ page }) => {
  await page.goto('/#work');

  const projects = page.locator('#work-list article:visible');
  await expect(projects).toHaveCount(6);

  const security = page.getByRole('button', { name: 'Security', exact: true });
  await security.focus();
  await page.keyboard.press('Enter');
  await expect(security).toHaveAttribute('aria-pressed', 'true');
  await expect(projects).toHaveCount(1);
  await expect(projects.first().getByRole('heading')).toHaveText('L.I.E.S.');
  await expect(page.locator('[data-filter-status]')).toHaveText('1 project shown.');
  const index = page.getByRole('navigation', { name: 'Jump to project' });
  await expect(index.getByRole('link')).toHaveCount(1);

  const disclosure = projects.first().getByText('Case study', { exact: true });
  await disclosure.focus();
  await page.keyboard.press('Enter');
  await expect(projects.first().getByText('Contribution')).toBeVisible();

  await page.getByRole('button', { name: 'All work' }).click();
  await expect(projects).toHaveCount(6);
});

test('tracks the visible project and jumps to the selected card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#work');

  const index = page.getByRole('navigation', { name: 'Jump to project' });
  await page.locator('#lies').evaluate((card) => card.scrollIntoView({ block: 'start' }));
  await expect(index.getByRole('link', { name: 'L.I.E.S.' })).toHaveAttribute('aria-current', 'location');
  await expect(index).toBeInViewport();

  const zenny = index.getByRole('link', { name: 'Zenny' });
  await zenny.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#zenny$/);
  await expect(zenny).toHaveAttribute('aria-current', 'location');
  await expect(page.locator('#zenny')).toBeFocused();
});

test('inspects stack tools and updates the project reference link', async ({ page }) => {
  await page.goto('/#skills');

  const bench = page.locator('[data-stack-bench]');
  await expect(bench.locator('[data-bench-tool]')).toHaveText('Android platform');

  const cyber = page.getByRole('button', { name: 'Cybersecurity', exact: true });
  await cyber.focus();
  await page.keyboard.press('Enter');
  await expect(cyber).toHaveAttribute('aria-pressed', 'true');
  await expect(bench.locator('[data-bench-tool]')).toHaveText('Cybersecurity');
  await expect(bench.locator('[data-bench-layer]')).toContainText('Layer 02');
  await expect(bench.locator('[data-bench-link]')).toHaveAttribute('href', '#lies');
});

test('opens the field shell easter egg, runs commands, and toggles blueprint mode', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('Backquote');
  const dialog = page.getByRole('dialog', { name: /field shell/i });
  await expect(dialog).toBeVisible();

  const input = dialog.getByLabel('Terminal command');
  await input.fill('neofetch');
  await input.press('Enter');
  await expect(dialog).toContainText('Nothing Phone (2a)');

  await input.fill('blueprint');
  await input.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blueprint');

  await page.goto('/resume/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blueprint');

  await page.keyboard.press('Backquote');
  const resumeDialog = page.getByRole('dialog', { name: /field shell/i });
  const resumeInput = resumeDialog.getByLabel('Terminal command');
  await resumeInput.fill('blueprint');
  await resumeInput.press('Enter');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'blueprint');

  await page.keyboard.press('Escape');
  await expect(resumeDialog).toBeHidden();
});

test('exposes complete SEO metadata and structured data graph', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  await expect(page.locator('link[rel="sitemap"]')).toHaveAttribute('href', '/sitemap.xml');

  const graph = await page.locator('script[type="application/ld+json"]').evaluate((el) => JSON.parse(el.textContent || '{}')['@graph']);
  const types = graph.map((item: { '@type': string }) => item['@type']);
  expect(types).toEqual(expect.arrayContaining(['WebSite', 'Person', 'ProfilePage', 'ItemList']));
});

test('pings the section rail dots on tap and jumps when a rail dot is clicked', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const aboutStop = page.locator('[data-rail-stop="about"]');
  const box = await aboutStop.boundingBox();
  expect(box).not.toBeNull();

  // Click near the rail dot and verify the tap wavefront pings it
  await page.mouse.click(box!.x - 90, box!.y);
  await expect(aboutStop).toHaveAttribute('data-ping', '');

  // Click the contact rail dot and verify it navigates to #contact
  const contactStop = page.locator('[data-rail-stop="contact"]');
  await contactStop.click();
  await expect(contactStop).toHaveAttribute('data-current', '');
});

test('toggles Blueprint theme from header, opens quick jump with Ctrl+K, and inspects schematic callouts', async ({ page }) => {
  await page.goto('/');

  const toggle = page.locator('.site-header [data-theme-toggle]');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blueprint');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'blueprint');

  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: /field shell/i });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  const liesCapture = page.locator('#lies .signal-node[data-step="1"]');
  await liesCapture.scrollIntoViewIfNeeded();
  await liesCapture.click();
  await expect(page.locator('#lies [data-signal-callout]')).toContainText('Scapy packet capture');
});

test('updates hero HUD tag, prefills contact topic subject, and serves custom 404 page', async ({ page }) => {
  await page.goto('/');

  await page.locator('[data-stage="2"]').click();
  await expect(page.locator('[data-trace-hud]')).toContainText('03 ·');

  const linuxTopic = page.getByRole('button', { name: 'Linux & Security', exact: true });
  await linuxTopic.scrollIntoViewIfNeeded();
  await linuxTopic.click();
  await expect(page.locator('[data-email-cta]')).toHaveAttribute('href', /subject=Linux/);

  await page.goto('/404');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Route not found');
  await expect(page.getByRole('link', { name: /Return home/i })).toHaveAttribute('href', '/');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });

  test('shows the portfolio and retains native case-study controls', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Project Aerodactyl' })).toBeVisible();
    await expect(page.locator('#work-list article:visible')).toHaveCount(6);
    await expect(page.getByRole('group', { name: 'Filter projects' })).toBeHidden();

    const firstProject = page.locator('#work-list article').first();
    await firstProject.getByText('Case study', { exact: true }).click();
    await expect(firstProject.getByText('Outcome')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});
