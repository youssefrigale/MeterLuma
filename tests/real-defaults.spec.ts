import { navigate, openNavigation } from './navigation';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('fresh startup and saved prototype preferences use real-data mode without invented numbers', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expect(page.getByText('Live', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByText('Sample data only', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.locator('.quick-update')).toHaveText('Next update in 5m');
  await openNavigation(page);
  await expect(page.locator('.quick-rail-providers button')).toHaveCount(0);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Costs', exact: true })).toHaveCount(0);
  await page.evaluate(() => {
    localStorage.setItem('meterluma.settings.v1', JSON.stringify({ demo: true, theme: 'dark', enabled: ['codex'] }));
    localStorage.removeItem('meterluma.settings.v2');
  });
  await page.reload();
  await expect(page.getByText('Live', { exact: true })).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await openNavigation(page);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Codex details', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});

test('Claude device tokens and model shares come from local history without any quota request', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('meterluma.settings.v2', JSON.stringify({ legalVersion: '1.1-providers-6', demo: false, liveProviders: ['claude'], enabled: ['claude'] }));
    const calls: string[] = [];
    Object.assign(window, { isTauri: true, nativeCommands: calls, __TAURI_INTERNALS__: { invoke: async (command: string) => {
      calls.push(command);
      if (command === 'refresh_provider') throw new Error('Claude quotas must never be requested');
      if (command === 'read_usage_history') return {
        available: true, partial: false, recordCount: 2, scannedAt: Date.now(), today: '2026-10-13', coverageStart: '2026-10-12',
        days: [{ date: '2026-10-12', inputTokens: 800, cachedInputTokens: 600, cacheWriteTokens: 0, outputTokens: 200, totalTokens: 1000, estimatedCostUsd: null, unpricedTokens: 1000 }, { date: '2026-10-13', inputTokens: 1800, cachedInputTokens: 1400, cacheWriteTokens: 0, outputTokens: 200, totalTokens: 2000, estimatedCostUsd: null, unpricedTokens: 2000 }],
        models: [{ name: 'recorded-model-a', totalTokens: 2000 }, { name: 'recorded-model-b', totalTokens: 1000 }],
      };
    } } });
  });
  await page.goto('/');
  await navigate(page, 'Claude details');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.locator('.dial-counts dd').first()).toHaveText('2K');
  await expect(page.locator('.usage-history')).toContainText('Recorded on this device');
  await expect(page.locator('.usage-history')).not.toContainText('$');
  await page.getByRole('tab', { name: 'Models' }).click();
  await expect(page.locator('.usage-history')).toContainText('recorded-model-a');
  await expect(page.locator('.usage-history')).toContainText('66.7%');
  await expect(page.locator('.quick-statistics')).toHaveCount(0);
  await expect(page.locator('.quick-models dl > div')).toHaveCount(2);
  await expect(page.locator('.quick-sparkbars')).toHaveCount(1);
  await expect(page.locator('.quick-reconnect')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Claude subscription status' })).toContainText('Subscription status unavailable');
  await expect(page.getByRole('region', { name: 'Claude subscription status' })).toContainText('Local history cannot show whether your plan is active or paused.');
  await expect(page.locator('.quick-detail')).toContainText("MeterLuma reads token counts from Claude Code's local logs. It does not read the Claude sign-in or contact Anthropic.");
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { nativeCommands: string[] }).nativeCommands)).not.toContain('refresh_provider');
});
