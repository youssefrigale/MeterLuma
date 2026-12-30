import { navigate, openNavigation } from './navigation';
import { test, expect } from '@playwright/test';


test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('meterluma.settings.v2')) localStorage.setItem('meterluma.settings.v2', JSON.stringify({ demo: true }));
  });
});
test('tray panel exposes costs, remaining limits, a fixed Options footer and Connections', async ({ page }) => {
  await page.goto('/');
  await page.setViewportSize({ width: 360, height: 660 });
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(page.getByRole('progressbar', { name: 'Codex Session remaining' })).toHaveAttribute('aria-valuenow', '78');
  await expect(page.locator('.quick-provider').filter({ hasText: 'Claude' })).toContainText('Local history only');
  await expect(page.getByText('Demo', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sample spend today $8.42' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.locator('.quick-footer').evaluate(element => element.getBoundingClientRect().bottom <= window.innerHeight)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('.quick-scroll').evaluate(element => element.scrollTop = element.scrollHeight);
  await expect(page.getByRole('heading', { name: 'Cursor', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^MeterLuma .+ options$/ })).toBeVisible();
  await page.getByRole('button', { name: /^MeterLuma .+ options$/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Open dashboard' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Connections' }).click();
  await expect(page.getByRole('heading', { name: 'Connections', exact: true })).toBeVisible();
  await expect(page.locator('.quick-connection:visible')).toHaveCount(3);
  await expect(page.getByText('More providers', { exact: true })).toBeVisible();
});

test('cost tabs recalculate samples and Options supports keyboard navigation to Settings', async ({ page }) => {
  await page.goto('/');
  await navigate(page, 'Costs');
  await page.getByRole('group', { name: 'Cost date range' }).getByRole('button', { name: 'Yesterday', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Yesterday simulated costs: $5.90' })).toBeVisible();
  await page.getByRole('button', { name: '30 Days', exact: true }).click();
  await expect(page.getByRole('group', { name: /30 Days simulated costs:/ })).toBeVisible();
  await expect(page.locator('.quick-cost-legend')).toContainText('$');
  await page.getByRole('button', { name: /^MeterLuma .+ options$/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Refresh now' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).not.toBeVisible();
  await expect(page.getByRole('button', { name: /^MeterLuma .+ options$/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Settings', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '5 min', exact: true })).toBeVisible();
  await expect(page.locator('.quick-version')).toHaveText(/MeterLuma \d+\.\d+\.\d+/);
  // Accessible names start with the visible text (WCAG 2.5.3).
  await expect(page.locator('.quick-version')).toHaveAccessibleName(/^MeterLuma \S+ options$/);
  await expect(page.locator('.quick-update')).toHaveText('Next update in 5m');
  await expect(page.locator('.quick-update')).toHaveAccessibleName('Next update in 5m, refresh now');
  await expect(page.getByRole('region', { name: 'Panel content' })).toBeVisible();
  await page.getByRole('button', { name: '15 min', exact: true }).click();
  await expect(page.locator('.quick-update')).toHaveText('Next update in 15m');
});

test('live tray panel hides Costs until a provider is chosen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('meterluma.settings.v2', JSON.stringify({ demo: false })));
  await page.goto('/');
  await openNavigation(page);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Costs', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('img')).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(0);
  await navigate(page, 'Overview');
  await page.getByRole('button', { name: 'Choose providers' }).click();
  await expect(page.getByRole('heading', { name: 'Connections', exact: true })).toBeVisible();
});

test('provider switcher isolates details and settings change bars, timers, order and visibility persistently', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await page.goto('/');
  await navigate(page, 'Claude details');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Claude', exact: true })).toBeVisible();
  await expect(page.locator('.quick-statistics')).toContainText('$4.26');
  await page.getByRole('tab', { name: 'Models' }).click();
  await expect(page.getByRole('img', { name: 'Claude simulated spending over 14 days' })).toBeVisible();
  await expect(page.locator('.quick-models')).toContainText('Illustrative');
  await navigate(page, 'Settings');
  await page.getByRole('button', { name: 'Used', exact: true }).click();
  await page.getByRole('button', { name: 'Absolute', exact: true }).click();
  await page.getByRole('button', { name: '24-hour', exact: true }).click();
  await page.getByRole('button', { name: '30 min', exact: true }).click();
  await page.getByRole('button', { name: 'Move Codex up' }).click();
  await page.getByRole('checkbox', { name: 'Cursor', exact: true }).uncheck();
  await navigate(page, 'Overview');
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('article').first()).toContainText('Codex');
  await expect(page.getByRole('progressbar', { name: 'Codex Session used' })).toHaveAttribute('aria-valuenow', '22');
  await expect(page.locator('.quick-metric-caption').first()).not.toContainText('Resets in');
  await openNavigation(page);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Cursor details', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.getByRole('article').first()).toContainText('Codex');
  await navigate(page, 'Settings');
  await expect(page.getByRole('button', { name: '30 min', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Used', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('disabled selected provider returns to overview and leaving demo hides unconnected providers', async ({ page, context }) => {
  await page.goto('/');
  await navigate(page, 'Cursor details');
  // Settings saved elsewhere (another copy of the panel here) reach the open panel.
  const other = await context.newPage();
  await other.goto('/');
  await navigate(other, 'Settings');
  await other.getByRole('checkbox', { name: 'Cursor', exact: true }).uncheck();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await navigate(page, 'Settings');
  await page.getByRole('checkbox', { name: 'Use sample data' }).uncheck();
  await page.getByRole('button', { name: 'Panel navigation' }).click();
  await expect(page.locator('.quick-rail-providers button')).toHaveCount(0);
  await navigate(page, 'Overview');
  await expect(page.getByRole('button', { name: 'Choose providers', exact: true })).toBeVisible();
  await expect(page.locator('.quick-statistics, .quick-models, .quick-sparkbars')).toHaveCount(0);
});
