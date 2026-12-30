import { navigate, openNavigation } from './navigation';
import { test, expect } from '@playwright/test';
import { LEGAL, SETTINGS_KEY, history, nativeBridge, nativeCalls, releaseNative } from './fixtures';

test.use({ viewport: { width: 360, height: 440 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15' });

for (const theme of ['dark', 'light']) test(`${theme} compact Mac panel keeps navigation and footer reachable`, async ({ page }, testInfo) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, theme, liveProviders: ['claude', 'codex', 'cursor'] },
    quotas: {
      codex: { plan: 'prolite', metrics: [{ label: 'Weekly', usedPercent: 12, resetIn: 6 * 86400000 }], codexAccount: { includedUsageAllowed: true, availableResets: 0, credits: { balance: 0, hasCredits: false, unlimited: false } } },
      cursor: { metrics: [{ label: 'Monthly', usedPercent: 35, resetIn: 12 * 86400000 }] },
    },
    histories: { claude: history(), codex: history({ tokens: 80000000, models: [{ name: 'model-alpha', share: .57 }, { name: 'model-beta', share: .33 }, { name: 'model-gamma', share: .1 }] }) },
  });
  await page.goto('/');
  await expect(page.getByRole('progressbar', { name: 'Codex Weekly remaining' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath(`mac-overview-${theme}.png`) });
  const footer = await page.locator('.quick-footer').boundingBox();
  for (const name of ['Codex details', 'Claude details', 'Cursor details', 'Costs', 'Connections', 'Help', 'Settings', 'Overview']) {
    const menu = await openNavigation(page);
    await expect(menu.getByRole('button', { name, exact: true })).toBeInViewport();
    await menu.getByRole('button', { name, exact: true }).click();
    const currentFooter = await page.locator('.quick-footer').boundingBox();
    expect(currentFooter).toEqual(footer);
    expect(currentFooter!.y + currentFooter!.height).toBe(footer!.y + footer!.height);
    await expect(page.getByRole('button', { name: /^MeterLuma .+ options$/ })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (name === 'Codex details') {
      await expect(page.locator('.quick-plan')).toHaveText('Pro 5x');
      await page.getByRole('tab', { name: 'Models' }).click();
      await page.locator('.quick-models').scrollIntoViewIfNeeded();
      await expect(page.getByText('model-gamma')).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: testInfo.outputPath(`mac-codex-${theme}.png`) });
    }
    if (name === 'Settings') {
      await page.getByRole('button', { name: 'Manage connections', exact: true }).scrollIntoViewIfNeeded();
      await expect(page.getByRole('button', { name: 'Manage connections', exact: true })).toBeInViewport();
      await page.getByRole('button', { name: 'Panel navigation' }).click();
    }
  }
});

test('compact Mac consent dialog can scroll to its agreement controls', async ({ page }) => {
  await nativeBridge(page, { settings: { theme: 'dark' } });
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  const bounds = await dialog.boundingBox();
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(440);
  await page.getByText('Read the full license', { exact: true }).click();
  await page.getByRole('checkbox').scrollIntoViewIfNeeded();
  await expect(page.getByRole('checkbox')).toBeInViewport();
  await page.getByRole('button', { name: 'Quit', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Quit', exact: true })).toBeInViewport();
});

test('Mac menu-bar usage follows the selected provider and prefers its session window', async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, liveProviders: ['codex', 'cursor'] },
    histories: { codex: history() },
    quotas: {
      codex: { metrics: [{ label: 'Weekly', usedPercent: 65, resetIn: 86_400_000 }, { label: 'Session', usedPercent: 27, resetIn: 3_600_000 }] },
      cursor: { metrics: [{ label: 'Monthly', usedPercent: 40, resetIn: 86_400_000 }] },
    },
  });
  await page.goto('/');
  const menuStatus = async () => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.status;
  await expect.poll(menuStatus).toEqual({ provider: 'codex', remaining: 73, cached: false, demo: false, warning: false });
  expect((await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.summary).toContain('Codex Session 73% left');
  await navigate(page, 'Cursor details');
  await expect.poll(menuStatus).toEqual({ provider: 'cursor', remaining: 60, cached: false, demo: false, warning: false });
  await navigate(page, 'Codex details');
  await expect.poll(menuStatus).toEqual({ provider: 'codex', remaining: 73, cached: false, demo: false, warning: false });
});

for (const expired of [false, true]) test(`Mac menu-bar ${expired ? 'clears expired' : 'labels cached'} quota usage`, async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, liveProviders: ['codex'] },
    quotas: { codex: { error: { code: 'rate_limited', message: 'Please retry later.' }, retryIn: 3_600_000, snapshot: { ageMs: 120_000, metrics: [{ label: 'Weekly', usedPercent: 100, resetIn: expired ? -60_000 : 86_400_000 }] } } },
  });
  await page.goto('/');
  await expect(page.getByRole('article').filter({ hasText: 'Codex' })).toContainText(expired ? 'Live allowances unavailable' : 'Last updated at');
  await expect.poll(async () => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.status)
    .toEqual(expired ? null : { provider: 'codex', remaining: 0, cached: true, demo: false, warning: true });
});

test('Mac menu-bar omits a percentage for local history without subscription quotas', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, liveProviders: ['claude'] }, histories: { claude: history() } });
  await page.goto('/');
  await expect(page.getByText(/Local history only · .* tokens today/)).toBeVisible();
  await expect.poll(async () => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.status).toBeNull();
});

const additionalConnection = (id: string) => ({ id, label: id, enabled: true, consentVersion: 1 });
const menuBarSetup = (settings: Record<string, unknown> = {}) => ({
  settings: { legalVersion: LEGAL, liveProviders: ['claude', 'codex', 'cursor'], additionalConnections: [additionalConnection('deepseek'), additionalConnection('opencode')], ...settings },
  histories: { claude: history(), codex: history() },
  quotas: {
    codex: { metrics: [{ label: 'Session', usedPercent: 27, resetIn: 3_600_000 }, { label: 'Weekly', usedPercent: 65, resetIn: 86_400_000 }] },
    cursor: { metrics: [{ label: 'Monthly', usedPercent: 80, resetIn: 86_400_000 }] },
  },
  additional: {
    deepseek: { name: 'DeepSeek', amounts: [{ label: 'Balance', value: 8.76, currency: 'CNY', unit: '' }] },
    opencode: { name: 'OpenCode', metrics: [{ label: 'Monthly', usedPercent: 40, resetAt: null }] },
  },
});
const lastTrayCall = async (page: import('@playwright/test').Page) => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args;

test('Mac menu bar shows the pending provider and its first reading with the panel hidden', async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, liveProviders: ['claude', 'codex'] },
    holdShortcut: true,
    histories: { claude: history(), codex: history() },
    quotas: { codex: { metrics: [{ label: 'Session', usedPercent: 42, resetIn: 3_600_000 }] } },
  });
  await page.addInitScript(() => Object.defineProperty(document, 'visibilityState', { value: 'hidden' }));
  await page.goto('/');
  await expect.poll(() => lastTrayCall(page)).toMatchObject({
    summary: 'Reading usage…', status: { provider: 'codex', value: '…' },
  });
  await releaseNative(page);
  await expect.poll(() => lastTrayCall(page)).toMatchObject({
    status: { provider: 'codex', remaining: 58, cached: false },
  });
});

test('Mac menu bar can show several providers side by side in sidebar order', async ({ page }) => {
  await nativeBridge(page, menuBarSetup());
  await page.goto('/');
  await expect.poll(async () => (await lastTrayCall(page))?.status).toEqual({ provider: 'codex', remaining: 73, cached: false, demo: false, warning: false });
  expect(await lastTrayCall(page)).not.toHaveProperty('items');

  await navigate(page, 'Settings');
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Menu bar providers', exact: true }) });
  await expect(section.getByRole('button', { name: 'One', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await section.getByRole('button', { name: 'Up to 3', exact: true }).click();
  // Claude reads local history only, so it has no allowance to show; a low allowance carries the warning.
  await expect.poll(async () => { const call = await lastTrayCall(page); return call && { items: call.items, more: call.more }; }).toEqual({
    items: [
      { provider: 'codex', remaining: 73, cached: false, demo: false, warning: false },
      { provider: 'cursor', remaining: 20, cached: false, demo: false, warning: true },
      { provider: 'deepseek', value: 'CNY 8.76', cached: false, demo: false, warning: false },
    ],
    more: 1,
  });
  expect(JSON.parse(await page.evaluate(key => localStorage.getItem(key)!, SETTINGS_KEY)).trayProviders).toBe(3);

  await section.getByRole('button', { name: 'Up to 5', exact: true }).click();
  await expect.poll(async () => { const call = await lastTrayCall(page); return call && [(call.items as { provider: string }[]).map(item => item.provider), call.more]; })
    .toEqual([['codex', 'cursor', 'deepseek', 'opencode'], 0]);

  await section.getByRole('button', { name: 'One', exact: true }).click();
  await expect.poll(async () => (await lastTrayCall(page))?.items).toBeUndefined();
  expect((await lastTrayCall(page))?.status).toEqual({ provider: 'codex', remaining: 73, cached: false, demo: false, warning: false });
});

test('Mac menu-bar providers follow the chosen weekly window and keep cached readings marked', async ({ page }) => {
  await nativeBridge(page, {
    ...menuBarSetup({ trayProviders: 5, trayMetric: 'weekly' }),
    quotas: {
      codex: { error: { code: 'rate_limited', message: 'Please retry later.' }, retryIn: 3_600_000, snapshot: { ageMs: 120_000, metrics: [{ label: 'Weekly', usedPercent: 65, resetIn: 86_400_000 }] } },
      cursor: { metrics: [{ label: 'Monthly', usedPercent: 10, resetIn: 86_400_000 }] },
    },
  });
  await page.goto('/');
  await expect.poll(async () => (await lastTrayCall(page))?.items).toEqual([
    { provider: 'codex', remaining: 35, cached: true, demo: false, warning: false },
    { provider: 'cursor', remaining: 90, cached: false, demo: false, warning: false },
    { provider: 'deepseek', value: 'CNY 8.76', cached: false, demo: false, warning: false },
    { provider: 'opencode', remaining: 60, cached: false, demo: false, warning: false },
  ]);
  expect((await lastTrayCall(page))?.summary).toMatch(/^Codex Weekly 35% left \(cached\) · Cursor Monthly 90% left · DeepSeek · Balance: CNY 8.76 · OpenCode · Monthly 60% left · Codex: usage lookup failed/);
});
