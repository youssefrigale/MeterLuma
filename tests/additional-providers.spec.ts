import { navigate, openNavigation } from './navigation';
import { test, expect } from '@playwright/test';
import { LEGAL, SETTINGS_KEY, nativeBridge, nativeCalls, countCalls } from './fixtures';
import catalog from '../src/additional/catalog.json' with { type: 'json' };

const balance = { amounts: [{ label: 'Balance', value: 8.76, currency: 'CNY', unit: '' }] };
const connection = (id: string) => ({ id, label: id, enabled: true, consentVersion: 1 });

test('Settings hides and restores OpenCode without disconnecting it', async ({ page }) => {
  const name = 'OpenCode Go / Go Plus';
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, enabled: ['claude', 'codex'], liveProviders: ['claude', 'codex'], additionalConnections: [connection('opencode')] },
    additional: { opencode: { metrics: [{ label: 'Weekly', usedPercent: 20, resetAt: Date.now() + 3_600_000 }] } },
  });
  await page.goto('/');
  const openCode = page.locator('.dial-navigation').getByRole('button', { name: `${name} details`, exact: true });
  const checkbox = page.getByRole('checkbox', { name, exact: true });
  await openNavigation(page);
  await expect(openCode).toBeVisible();
  await navigate(page, 'Settings');
  await checkbox.uncheck();
  await page.getByRole('button', { name: 'Panel navigation' }).click();
  await expect(openCode).toHaveCount(0);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Claude details', exact: true })).toBeVisible();
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Codex details', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('article').filter({ hasText: name })).toHaveCount(0);
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search providers', exact: true }).fill('OpenCode');
  await expect(page.getByRole('button', { name: `Disconnect ${name}`, exact: true })).toBeVisible();

  await navigate(page, 'Settings');
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await page.getByRole('button', { name: 'Panel navigation' }).click();
  await expect(openCode).toBeVisible();
  await expect.poll(() => countCalls(page, 'refresh_additional_provider')).toBe(1);
  expect(await countCalls(page, 'forget_additional_provider')).toBe(0);
});

test('CLI readers require separate consent and unavailable providers never offer a tracking connection', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] } });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  for (const provider of catalog.filter(provider => provider.source === 'cli')) {
    await page.getByRole('button', { name: `Connect ${provider.name}`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: `Connect ${provider.name}` });
    await expect(dialog.locator('input[type="password"]')).toHaveCount(0);
    await expect(dialog).toContainText('No model prompt is sent.');
    await expect(dialog.getByRole('button', { name: `Connect ${provider.name}` })).toBeDisabled();
    await page.keyboard.press('Escape');
  }
  await page.getByText('Other requested providers', { exact: true }).click();
  for (const provider of catalog.filter(provider => provider.state !== 'ready')) {
    await expect(page.getByRole('button', { name: `Connect ${provider.name}`, exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: `Open ${provider.name} dashboard`, exact: true })).toBeVisible();
  }
  expect(await countCalls(page, 'connect_additional_provider')).toBe(0);
  expect(await countCalls(page, 'refresh_additional_provider')).toBe(0);
});

test('the footer countdown refreshes usage without changing provider connections', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [], additionalConnections: [connection('deepseek')] }, additional: { deepseek: balance } });
  await page.goto('/');
  const refresh = page.getByRole('button', { name: /^Next update in \d+m, refresh now$/ });
  await expect(refresh).toBeEnabled();
  // Take the baseline after the startup lookups have rendered, so none of them can land after it.
  await expect(page.getByRole('article').filter({ hasText: 'DeepSeek' })).toContainText('8.76');
  const before = await countCalls(page, 'refresh_additional_provider');
  await refresh.click();
  await expect.poll(() => countCalls(page, 'refresh_additional_provider')).toBe(before + 1);
  expect(await countCalls(page, 'connect_additional_provider')).toBe(0);
});

for (const scope of [
  { id: 'gemini', name: 'Gemini CLI', tokenLabel: 'Gemini OAuth access token', fieldLabel: 'Cloud project ID', field: 'projectId' },
  { id: 'fireworks', name: 'Fireworks', tokenLabel: 'Fireworks API key', fieldLabel: 'Fireworks account ID', field: 'accountId' },
  { id: 'zed', name: 'Zed', tokenLabel: 'Zed access token', fieldLabel: 'Zed user ID', field: 'userId' },
]) {
  test(`${scope.name} keeps its token and routing ID out of preferences`, async ({ page }) => {
    await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] }, additional: { [scope.id]: balance } });
    await page.goto('/');
    await navigate(page, 'Connections');
    await page.getByText('More providers', { exact: true }).click();
    await page.getByRole('button', { name: `Connect ${scope.name}`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: `Connect ${scope.name}` });
    await dialog.getByLabel(scope.tokenLabel, { exact: true }).fill('synthetic-scope-token');
    await dialog.getByRole('checkbox').check();
    await expect(dialog.getByRole('button', { name: `Connect ${scope.name}` })).toBeDisabled();
    await dialog.getByLabel(scope.fieldLabel, { exact: true }).fill('synthetic-scope-id');
    await dialog.getByRole('button', { name: `Connect ${scope.name}` }).click();
    await expect(dialog).toBeHidden();
    const request = (await nativeCalls(page)).find(call => call.command === 'connect_additional_provider');
    expect(JSON.parse(request!.args.token as string)).toEqual({ accessToken: 'synthetic-scope-token', [scope.field]: 'synthetic-scope-id' });
    const preferences = await page.evaluate(key => localStorage.getItem(key), SETTINGS_KEY);
    expect(preferences).not.toContain('synthetic-scope-token');
    expect(preferences).not.toContain('synthetic-scope-id');
  });
}

test('an additional provider requires its own consent and stores no key in preferences', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] }, additional: { deepseek: balance } });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  expect(await countCalls(page, 'refresh_additional_provider')).toBe(0);
  await page.getByRole('button', { name: 'Connect DeepSeek', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Connect DeepSeek' });
  await dialog.getByLabel('API key', { exact: true }).fill('synthetic-test-key');
  await expect(dialog.getByRole('button', { name: 'Connect DeepSeek' })).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Connect DeepSeek' }).click();
  await expect(dialog).toBeHidden();
  await navigate(page, 'DeepSeek details');
  await expect(page.getByRole('region', { name: 'DeepSeek reported amounts' })).toContainText('CNY 8.76');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect.poll(async () => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.status).toMatchObject({ provider: 'deepseek', value: 'CNY 8.76' });
  const preferences = await page.evaluate(key => localStorage.getItem(key), SETTINGS_KEY);
  expect(preferences).not.toContain('synthetic-test-key');
  expect(JSON.parse(preferences!).additionalConnections).toEqual([expect.objectContaining({ id: 'deepseek', consentVersion: 1 })]);
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  await page.getByRole('button', { name: 'Disconnect DeepSeek', exact: true }).click();
  await openNavigation(page);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'DeepSeek details', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await countCalls(page, 'forget_additional_provider')).toBe(1);
});

test('failed key replacement clears the password and preserves the saved connection', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [], additionalConnections: [connection('deepseek')] }, additional: { deepseek: balance }, additionalTokenError: 'The key cannot read usage.' });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  await page.getByRole('button', { name: 'Replace DeepSeek key' }).click();
  const dialog = page.getByRole('dialog', { name: 'Connect DeepSeek' });
  await dialog.getByLabel('API key', { exact: true }).fill('synthetic-rejected-key');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Connect DeepSeek' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('The key cannot read usage.');
  await expect(dialog.getByLabel('API key', { exact: true })).toHaveValue('');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).additionalConnections, SETTINGS_KEY)).toEqual([connection('deepseek')]);
});

test('one malformed provider cannot hide valid quotas and reopening refreshes only after the interval', async ({ page }) => {
  const start = new Date('2026-10-27T12:00:00Z'); await page.clock.install({ time: start });
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, enabled: [], liveProviders: [], refreshMinutes: 5, additionalConnections: [connection('synthetic'), connection('deepseek')] },
    additional: { synthetic: { name: 'Synthetic', metrics: [{ label: 'Session', usedPercent: 20, resetAt: start.getTime() + 3_600_000 }] }, deepseek: { amounts: [] } },
  });
  await page.goto('/');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '80');
  await expect(page.getByText('The provider returned an unsupported usage snapshot.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh usage' })).toBeEnabled();
  const before = await countCalls(page, 'refresh_additional_provider');
  await page.clock.setSystemTime(new Date(start.getTime() + 6 * 60_000));
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('focus')); });
  await expect.poll(() => countCalls(page, 'refresh_additional_provider')).toBe(before + 2);
  await navigate(page, 'Synthetic details');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '80');
});

test('local-only providers require consent without a password and show token amounts', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] }, additional: { xal: { name: 'Xal', amounts: [{ label: 'Today', value: 135, currency: null, unit: 'tokens' }] } } });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  await page.getByRole('button', { name: 'Connect Xal', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Connect Xal' });
  await expect(dialog.locator('input[type="password"]')).toHaveCount(0);
  await expect(dialog).toContainText('No credentials are read and no network requests are made.');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Connect Xal' }).click();
  await navigate(page, 'Xal details');
  await expect(page.getByRole('region', { name: 'Xal reported amounts' })).toContainText('135 tokens');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});

test('many connected providers keep the Mac footer and settings reachable on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 440 });
  const providers = catalog.filter(provider => provider.state === 'ready');
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [], additionalConnections: providers.map(provider => connection(provider.id)) }, additional: Object.fromEntries(providers.map(provider => [provider.id, balance])) });
  await page.goto('/');
  await openNavigation(page);
  await expect(page.locator('.quick-rail-providers button')).toHaveCount(providers.length);
  const last = page.locator('.dial-navigation').getByRole('button', { name: `${providers.at(-1)!.name} details`, exact: true });
  await last.scrollIntoViewIfNeeded(); await last.click();
  await expect(page.getByRole('heading', { name: providers.at(-1)!.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Panel navigation' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^MeterLuma .+ options$/ })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('picker searches an account label, filters its source and locates dashboard-only providers', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, additionalConnections: [{ ...connection('deepseek'), label: 'Studio' }] }, additional: { deepseek: balance } });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search providers' });
  const filter = page.getByRole('combobox', { name: 'Filter providers' });
  await search.fill('studiO');
  await expect(page.getByRole('button', { name: 'Disconnect DeepSeek' })).toBeVisible();
  await filter.click();
  await page.getByRole('option', { name: 'CLI', exact: true }).click();
  await expect(page.getByText('No matching providers.')).toBeVisible();
  await search.fill('');
  await expect(page.getByRole('button', { name: 'Connect Qoder', exact: true })).toBeVisible();
  await filter.click();
  await page.getByRole('option', { name: 'All', exact: true }).click();
  await search.fill('duck');
  await expect(page.getByRole('button', { name: 'Open Duck.ai dashboard' })).toBeVisible();
});

test('a key replacement refuses the secure write if its new account label cannot be saved', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, additionalConnections: [connection('deepseek')] }, additional: { deepseek: balance } });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  await page.getByRole('button', { name: 'Replace DeepSeek key' }).click();
  const dialog = page.getByRole('dialog', { name: 'Connect DeepSeek' });
  await dialog.getByLabel('API key').fill('synthetic-replacement');
  await dialog.getByLabel('Account label').fill('New account');
  await dialog.getByRole('checkbox').check();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); }; });
  await dialog.getByRole('button', { name: 'Connect DeepSeek' }).click();
  await expect(dialog.getByRole('alert')).toContainText('settings could not be saved');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).additionalConnections, SETTINGS_KEY)).toEqual([connection('deepseek')]);
  expect((await nativeCalls(page)).filter(call => call.command === 'finish_connection_change').map(call => call.args.saved)).toEqual([false]);
});

test('interrupted credential cleanup can finish after a restart without reloading usage', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, pendingCredentialRemovals: ['external-deepseek'] } });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  const row = page.locator('.provider-picker-row').filter({ has: page.getByRole('heading', { name: 'DeepSeek', exact: true }) });
  await row.getByRole('button', { name: 'Finish removing saved key' }).click();
  await expect(row.getByRole('button', { name: 'Finish removing saved key' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Connect DeepSeek' })).toBeVisible();
  expect(await countCalls(page, 'refresh_additional_provider')).toBe(0);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).pendingCredentialRemovals, SETTINGS_KEY)).toEqual([]);
});

test('a provider response with no supported reading cannot save a new key', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL }, additional: { deepseek: { amounts: [], metrics: [] } } });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  await page.getByRole('button', { name: 'Connect DeepSeek', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Connect DeepSeek' });
  await dialog.getByLabel('API key').fill('synthetic-key');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Connect DeepSeek' }).click();
  await expect(dialog.getByRole('alert')).toContainText('unsupported usage snapshot');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).additionalConnections ?? [], SETTINGS_KEY)).toEqual([]);
  expect((await nativeCalls(page)).filter(call => call.command === 'finish_connection_change').map(call => call.args.saved)).toEqual([false]);
});

for (const interrupt of ['before', 'after'] as const) test(`restart resolves an interrupted replacement ${interrupt} the vault commit before reading its balance`, async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, additionalConnections: [{ ...connection('deepseek'), label: 'Original account' }] }, additional: { deepseek: balance }, interruptCredentialWrite: interrupt });
  await page.goto('/');
  await navigate(page, 'Connections');
  await page.getByText('More providers', { exact: true }).click();
  await page.getByRole('button', { name: 'Replace DeepSeek key' }).click();
  const dialog = page.getByRole('dialog', { name: 'Connect DeepSeek' });
  await dialog.getByLabel('Account label').fill('Replacement account');
  await dialog.getByLabel('API key').fill('synthetic-new');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Connect DeepSeek' }).click();
  const preferences = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), SETTINGS_KEY);
  await expect.poll(async () => (await preferences()).pendingCredentialWrites?.length).toBe(1);
  expect((await preferences()).additionalConnections[0].label).toBe('Original account');
  if (interrupt === 'after') await expect.poll(() => page.evaluate(() => sessionStorage.getItem('mock-vault.deepseek'))).toBeTruthy();
  await page.reload();
  await expect.poll(async () => (await preferences()).pendingCredentialWrites).toEqual([]);
  expect((await preferences()).additionalConnections[0].label).toBe(interrupt === 'after' ? 'Replacement account' : 'Original account');
  await expect.poll(() => countCalls(page, 'refresh_additional_provider')).toBeGreaterThan(0);
  const commands = (await nativeCalls(page)).map(call => call.command);
  expect(commands.indexOf('saved_connection_matches')).toBeLessThan(commands.indexOf('refresh_additional_provider'));
  expect(await page.evaluate(key => localStorage.getItem(key), SETTINGS_KEY)).not.toContain('synthetic-new');
});

test('an unreadable interrupted key stays isolated until the owner explicitly disconnects it', async ({ page }) => {
  const pending = { id: 'external-deepseek', generation: 'cf7217dc-4fbe-4a82-8144-050c726f15c2', label: 'Replacement account' };
  await nativeBridge(page, { settings: { legalVersion: LEGAL, pendingCredentialWrites: [pending], additionalConnections: [connection('deepseek')] }, generationError: 'Saved token could not be read.' });
  await page.goto('/');
  await navigate(page, 'Connections');
  const interrupted = page.getByRole('group', { name: 'DeepSeek', exact: true });
  await expect(interrupted.getByRole('status')).toHaveText('Saved token could not be read.');
  expect(await countCalls(page, 'refresh_additional_provider')).toBe(0);
  await interrupted.getByRole('button', { name: 'Disconnect DeepSeek' }).click();
  await expect(interrupted).toHaveCount(0);
  const settings = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), SETTINGS_KEY);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).pendingCredentialRemovals, SETTINGS_KEY)).toEqual([]);
  expect(settings.additionalConnections).toEqual([]);
  expect(settings.pendingCredentialWrites).toEqual([]);
});
