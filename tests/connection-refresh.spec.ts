import { expect, test, type Page } from '@playwright/test';
import { LEGAL, history, holdNative, nativeBridge, nativeCalls, releaseNative } from './fixtures';

const start = new Date('2030-01-01T00:00:00Z');
const connection = (id: string) => ({ id, label: id, consentVersion: 1 });
const balance = { amounts: [{ label: 'Balance', value: 12, currency: 'USD', unit: '' }] };
const calls = async (page: Page, command: string, id: string) => (await nativeCalls(page)).filter(call => call.command === command && call.args.providerId === id);
const tray = async (page: Page) => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args;
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
});

test('fast Claude quotas and a second provider cooldown leave other allowances and scans on their own clocks', async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, claudeLive: true, liveProviders: ['codex', 'claude'], refreshMinutes: 5, additionalConnections: [connection('deepseek'), connection('opencode')] },
    quotas: { claude: { metrics: [{ label: 'Session', usedPercent: 80, resetIn: 3_600_000 }] }, codex: { metrics: [{ label: 'Session', usedPercent: 25, resetIn: 3_600_000 }] } },
    histories: { claude: history(), codex: history() },
    additional: { deepseek: balance, opencode: { error: { message: 'Usage paused' }, retryIn: 3_600_000 } },
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Refresh usage' })).toBeEnabled();
  const before = (await nativeCalls(page)).length;
  const newLookups = async () => (await nativeCalls(page)).slice(before).filter(call => ['refresh_provider', 'read_usage_history', 'refresh_additional_provider'].includes(call.command)).map(call => call.command + ':' + call.args.providerId);
  await page.clock.runFor(30_000);
  await expect.poll(newLookups).toEqual(['refresh_provider:claude']);
  await page.clock.runFor(270_000);
  const lookups = await newLookups();
  expect(lookups.filter(call => call === 'refresh_additional_provider:deepseek')).toHaveLength(1);
  expect(lookups).not.toContain('refresh_additional_provider:opencode');
  expect(lookups.filter(call => call === 'read_usage_history:claude')).toHaveLength(1);
  expect(lookups.filter(call => call === 'refresh_provider:codex')).toHaveLength(1);
});

test('a failed quota publishes its cached reading before a slow history scan and expires it with the panel hidden', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, liveProviders: ['codex'], refreshMinutes: 60 }, quotas: {
    codex: { error: { code: 'rate_limited', message: 'Rate limited.' }, retryIn: 900_000, snapshot: { metrics: [{ label: 'Session', usedPercent: 42, resetIn: 45_000 }] } },
  } });
  await page.addInitScript(() => {
    const bridge = (window as unknown as { __TAURI_INTERNALS__: { invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown> } }).__TAURI_INTERNALS__;
    const invoke = bridge.invoke;
    bridge.invoke = (command, args) => command === 'read_usage_history' ? new Promise(() => {}) : invoke(command, args);
  });
  await page.goto('/');
  await expect.poll(async () => (await tray(page))?.status).toMatchObject({ provider: 'codex', remaining: 58, cached: true });
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(45_001);
  await expect.poll(async () => (await tray(page))?.status).toBeNull();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});

test('an individual balance refresh is fresh, changes no other connection, and exposes its source time in the footer', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], additionalConnections: [connection('deepseek'), connection('openrouter')] },
    additional: { deepseek: balance, openrouter: balance } });
  await page.goto('/');
  await page.getByRole('button', { name: 'DeepSeek details' }).click();
  await expect(page.locator('.quick-footer .quick-update')).toHaveAttribute('title', /Fetched/);
  await page.getByLabel('Connection health', { exact: true }).click();
  await expect(page.getByText('Last successful reading', { exact: true })).toBeVisible();
  const before = await calls(page, 'refresh_additional_provider', 'openrouter');
  await page.getByRole('button', { name: 'Refresh this connection' }).click();
  await expect.poll(async () => (await calls(page, 'refresh_additional_provider', 'deepseek')).at(-1)?.args.forceRefresh).toBe(true);
  expect(await calls(page, 'refresh_additional_provider', 'openrouter')).toHaveLength(before.length);
});

test('history counts never become tray balances and aged cached balances disappear without a click', async ({ page }) => {
  const end = start.getTime() + 1000;
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], refreshMinutes: 60, additionalConnections: [connection('cline'), connection('deepseek')] },
    additional: { cline: { amounts: [{ label: 'Tokens', value: 1000, currency: null, unit: 'tokens' }] }, deepseek: { ...balance, cached: true, fetchedAt: end - 290_000 } } });
  await page.goto('/');
  await expect.poll(async () => (await tray(page))?.status).toMatchObject({ provider: 'deepseek', value: 'USD 12.00', cached: true });
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(10_001);
  await expect.poll(async () => (await tray(page))?.status).toBeNull();
});

test('the native Mac wake expires a hidden balance and runs only an overdue retry when WebKit timers never fire', async ({ page }) => {
  const baseline = start.getTime() + 1000;
  const retryAt = baseline + 90_000;
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Macintosh)' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  });
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, refreshMinutes: 60, enabled: ['cursor'], liveProviders: ['cursor'], additionalConnections: [connection('deepseek')] },
    quotas: { cursor: { error: { code: 'rate_limited', message: 'Rate limited.' }, retryIn: 90_000 } },
    additional: { deepseek: { ...balance, cached: true, fetchedAt: baseline - 290_000 } },
  });
  await page.goto('/');
  const deadline = async () => (await nativeCalls(page)).filter(call => call.command === 'set_usage_wake').at(-1)?.args.deadline;
  const wake = () => page.evaluate(() => window.dispatchEvent(new Event('meterluma-usage-wake')));
  await expect.poll(async () => (await tray(page))?.status).toMatchObject({ provider: 'deepseek', value: 'USD 12.00' });
  await expect.poll(deadline).toBe(baseline + 10_001);
  const retries = (await calls(page, 'refresh_provider', 'cursor')).length;
  const balances = (await calls(page, 'refresh_additional_provider', 'deepseek')).length;

  // Moving wall time does not run any renderer timers. Only the native event can publish the expiry.
  await page.clock.setSystemTime(new Date(baseline + 10_001));
  await wake();
  await expect.poll(async () => (await tray(page))?.status).toBeNull();
  await expect.poll(deadline).toBe(retryAt + 1000);
  expect(await calls(page, 'refresh_provider', 'cursor')).toHaveLength(retries);

  await holdNative(page);
  await page.clock.setSystemTime(new Date(retryAt + 3500));
  await wake();
  await expect.poll(async () => (await calls(page, 'refresh_provider', 'cursor')).length).toBe(retries + 1);
  await expect.poll(deadline).toBe(baseline + 3_600_000);
  await wake();
  expect(await calls(page, 'refresh_provider', 'cursor')).toHaveLength(retries + 1);
  expect(await calls(page, 'refresh_additional_provider', 'deepseek')).toHaveLength(balances);
  await releaseNative(page);
  await expect.poll(deadline).toBe(retryAt + 3500 + 91_000);
});

test('a native Windows panel does not arm the Mac usage wake', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Windows NT 10.0)' }));
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: ['cursor'], liveProviders: ['cursor'] }, quotas: { cursor: { metrics: [{ label: 'Monthly', usedPercent: 15, resetIn: null }] } } });
  await page.goto('/');
  await expect.poll(async () => (await tray(page))?.status).toMatchObject({ provider: 'cursor', remaining: 85 });
  expect((await nativeCalls(page)).filter(call => call.command === 'set_usage_wake')).toEqual([]);
});
