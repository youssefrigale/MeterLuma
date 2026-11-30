import { test, expect, type Page } from '@playwright/test';
import { nativeBridge, nativeCalls, LEGAL, SETTINGS_KEY } from './fixtures';

const settingsPage = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true }).click();
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), SETTINGS_KEY);
const lastStatus = async (page: Page) => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.status;

test('pinned account and weekly window persist through navigation, restart, and a disconnected account', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)' }));
  await nativeBridge(page, { settings: { legalVersion: LEGAL, liveProviders: ['codex', 'cursor'], profiles: [{ key: 'work', providerId: 'codex', label: 'Work', directory: '/fixture/work' }] },
    quotas: { codex: { metrics: [{ label: 'Session', usedPercent: 30, resetIn: 3600000 }, { label: 'Weekly', usedPercent: 42, resetIn: 604800000 }] }, cursor: { metrics: [{ label: 'Monthly', usedPercent: 90, resetIn: 3600000 }] } } });
  await page.goto('/');
  await settingsPage(page);
  const pin = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Pin a menu bar meter' }) });
  await pin.getByRole('combobox', { name: 'Account' }).click();
  await page.getByRole('option', { name: 'Codex · Work' }).click();
  await pin.getByRole('combobox', { name: 'Quota window' }).click();
  await page.getByRole('option', { name: 'Weekly', exact: true }).click();
  await page.getByRole('button', { name: 'Cursor details' }).click();
  await expect.poll(() => lastStatus(page)).toMatchObject({ provider: 'codex', remaining: 58 });
  expect((await saved(page)).trayPin).toEqual({ provider: 'codex', connection: 'work', metric: 'Weekly' });
  await page.reload();
  await expect.poll(() => lastStatus(page)).toMatchObject({ provider: 'codex', remaining: 58 });
  await page.evaluate(key => { const settings = JSON.parse(localStorage.getItem(key)!); settings.profiles = []; localStorage.setItem(key, JSON.stringify(settings)); }, SETTINGS_KEY);
  await page.reload();
  await expect.poll(() => lastStatus(page)).toMatchObject({ provider: 'codex', value: '—' });
});

test('custom additional quota rule reaches the panel and desktop across reload without enabling balance alerts', async ({ page }) => {
  const connections = ['opencode', 'deepseek', 'kiro'].map(id => ({ id, label: id === 'opencode' ? 'Work quota' : id === 'kiro' ? 'Cached IDE' : 'Balance only', consentVersion: 1 }));
  await nativeBridge(page, { settings: { legalVersion: LEGAL, additionalConnections: connections, notifications: { enabled: true, thresholds: true, low: false, pace: false, resetMinutes: 0 } }, notificationPermission: 'authorized',
    additional: { opencode: { name: 'OpenCode', metrics: [{ label: 'Weekly', usedPercent: 83, resetAt: null }] }, deepseek: { name: 'DeepSeek', amounts: [{ label: 'Balance', value: 1, unit: 'USD', currency: 'USD' }] } } });
  await page.goto('/'); await settingsPage(page);
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Custom usage alerts', exact: true }) });
  await section.getByRole('combobox').click();
  await expect(page.getByRole('option', { name: 'Balance only' })).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Cached IDE' })).toHaveCount(0);
  await page.getByRole('option', { name: 'Work quota' }).click();
  await section.getByRole('button', { name: /add/i }).click();
  await expect(page.locator('.usage-alerts')).toContainText('Weekly');
  await expect.poll(async () => (await nativeCalls(page)).filter(call => call.command === 'queue_usage_notification').length).toBe(1);
  expect((await saved(page)).alerts[0]).toMatchObject({ providerId: 'opencode', connection: 'additional:opencode' });
  await page.reload(); await expect(page.locator('.usage-alerts')).toContainText('Weekly');
});

test('failed import keeps preview and can be retried before undo', async ({ page }) => {
  const preferences = { theme: 'dark', remaining: true, refreshMinutes: 15, enabled: ['codex'], resetStyle: 'relative', timeFormat: '24', providerOrder: ['codex','claude','cursor'], historyDays: 90, pacing: true, compactOverview: true, trayMetric: 'weekly' };
  await nativeBridge(page, { settings: { legalVersion: LEGAL, theme: 'light' }, preferenceImport: JSON.stringify({ kind: 'MeterLumaPreferences', formatVersion: 1, preferences }) });
  await page.goto('/'); await settingsPage(page);
  await page.getByRole('button', { name: 'Import preferences', exact: true }).click();
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, value) { if (k === key) { Storage.prototype.setItem = write; throw new Error('fixture write failure'); } write.call(this, k, value); };
  }, SETTINGS_KEY);
  await page.getByRole('button', { name: 'Apply preferences' }).click();
  await expect(page.getByRole('dialog')).toContainText('could not be saved');
  await expect(page.getByRole('button', { name: 'Undo preference import' })).toHaveCount(0);
  expect((await saved(page)).theme).toBe('light');
  await page.getByRole('button', { name: 'Apply preferences' }).click();
  expect((await saved(page)).theme).toBe('dark');
  await page.getByRole('button', { name: '30 min', exact: true }).click();
  await page.getByRole('button', { name: 'Undo preference import' }).click();
  expect((await saved(page)).refreshMinutes).toBe(30);
  expect((await saved(page)).theme).toBe('light');
});

test('reset clears optional display settings while preserving connection and language choices', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, language: 'en', enabled: ['codex'], ignoredLocalProviders: ['cursor'], compactOverview: true, pacing: true, expandedCards: ['core:codex:codex'], additionalProviderOrder: ['deepseek'], trayProviders: 5, trayMetric: 'weekly', trayPin: { provider: 'codex', connection: 'codex', metric: 'Weekly' } } });
  await page.goto('/'); await page.getByRole('button', { name: 'Help', exact: true }).click();
  await page.getByRole('button', { name: 'Reset preferences' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset preferences' }).click();
  const settings = await saved(page);
  expect(settings).toMatchObject({ legalVersion: LEGAL, language: 'en', enabled: ['codex'], ignoredLocalProviders: ['cursor'] });
  for (const key of ['compactOverview','pacing','expandedCards','additionalProviderOrder','trayProviders','trayMetric','trayPin']) expect(settings[key]).toBeUndefined();
});

test('a pinned live window expires while hidden and its tooltip preserves fractional allowance', async ({ page }) => {
  const now = new Date('2030-01-01T12:00:00Z');
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  await nativeBridge(page, { settings: { legalVersion: LEGAL, liveProviders: ['cursor'], refreshMinutes: 60, trayPin: { provider: 'cursor', connection: 'cursor', metric: 'Monthly' } },
    quotas: { cursor: { metrics: [{ label: 'Monthly', usedPercent: 99.6, resetIn: 30_000 }] } } });
  await page.goto('/');
  await expect.poll(() => lastStatus(page)).toMatchObject({ remaining: 1 });
  await expect.poll(async () => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.summary).toContain('0.4%');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(30_000);
  await expect.poll(() => lastStatus(page)).toMatchObject({ provider: 'cursor', value: '—' });
});
