import { navigate, openNavigation } from './navigation';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { LEGAL, SETTINGS_KEY, history, nativeBridge } from './fixtures';

const quota = { plan: 'prolite', metrics: [{ label: 'Weekly', usedPercent: 31, resetIn: 500000 }], codexAccount: { credits: { balance: 0, hasCredits: false, unlimited: false }, availableResets: 0, includedUsageAllowed: true } };
for (const theme of ['light', 'dark']) test(`Codex ${theme} shows plan, credits and reset count without invented charges`, async ({ page }, info) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, theme, liveProviders: ['codex'] }, quotas: { codex: quota }, histories: { codex: history() } });
  await page.setViewportSize({ width: 360, height: 660 });
  await page.goto('/');
  await navigate(page, 'Codex details');
  await expect(page.locator('.quick-plan')).toHaveText('Pro 5x');
  await expect(page.getByRole('progressbar', { name: 'Codex Weekly remaining' })).toHaveAttribute('aria-valuenow', '69');
  // The circular click target extends behind the weekly limit heading.
  const toggle = page.getByRole('button', { name: 'Switch between used and remaining' });
  await toggle.hover();
  await toggle.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await expect(toggle).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('.usage-history')).toBeVisible();
  await page.getByRole('tab', { name: 'Plan' }).click();
  const section = page.getByRole('region', { name: 'Codex subscription details', exact: true });
  await expect(section).toContainText('0 available');
  await expect(section).toContainText('0 credits');
  await expect(section.locator('dd').first()).toHaveText('Available');
  await expect(section).not.toContainText('$');
  await expect(page.getByRole('tab', { name: 'Plan' })).toHaveAttribute('aria-selected', 'true');
  await page.screenshot({ path: info.outputPath(`codex-${theme}.png`) });
  await section.locator('summary').click();
  await expect(section).toContainText('Local Codex sign-in');
  await expect(section).toContainText('Billing charges and renewal dates are not provided.');
  expect(await section.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
});

test('missing account fields stay unavailable instead of becoming zero or active', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, liveProviders: ['codex'] }, quotas: { codex: { plan: 'plus', metrics: quota.metrics } }, histories: { codex: history() } });
  await page.goto('/'); await navigate(page, 'Codex details');
  await page.getByRole('tab', { name: 'Plan' }).click();
  await page.locator('.quick-subscription summary').click();
  const rows = page.locator('.quick-subscription details dl').first().locator('dd');
  await expect(rows).toHaveText(['Unavailable', 'Unavailable', 'Unavailable']);
  await expect(page.locator('.quick-plan')).toHaveText('Plus');
});

test('cached subscription details keep their cached label and preserve blocked usage and unlimited credits', async ({ page }) => {
  const snapshot = { ...quota, codexAccount: { credits: { balance: null, hasCredits: true, unlimited: true }, availableResets: 2, includedUsageAllowed: false } };
  await nativeBridge(page, { settings: { legalVersion: LEGAL, liveProviders: ['codex'] }, quotas: { codex: { error: { code: 'unavailable', message: 'Offline' }, snapshot } }, histories: { codex: history() } });
  await page.goto('/'); await navigate(page, 'Codex details');
  await page.getByRole('tab', { name: 'Plan' }).click();
  const section = page.getByRole('region', { name: 'Cached Codex subscription details' });
  await expect(section.locator(':scope > dl dd')).toHaveText(['Not available', '2 available', 'Unlimited']);
  await expect(section.locator('summary')).toHaveText('Cached subscription details');
  await section.locator('summary').click();
  await expect(section).toContainText('Cached at');
});

test('weekly dial switches locally and leaves the session and saved preference alone', async ({ page }) => {
  const metrics = [{ label: 'Session', usedPercent: 52, resetIn: 3600000 }, { label: 'Weekly', usedPercent: 16, resetIn: 500000000 }];
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, liveProviders: ['codex'], remaining: true },
    quotas: { codex: { ...quota, metrics } }, histories: { codex: history({ cost: .2, unpriced: 10 }) },
  });
  await page.goto('/');
  await navigate(page, 'Codex details');
  await expect(page.locator('.dial-gauge')).toHaveAttribute('aria-valuenow', '84');
  await page.getByRole('button', { name: 'Switch between used and remaining' }).click();
  await expect(page.getByRole('progressbar', { name: 'Codex Weekly used' })).toHaveAttribute('aria-valuenow', '16');
  await expect(page.getByRole('progressbar', { name: 'Codex Session remaining' })).toHaveAttribute('aria-valuenow', '48');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).remaining, SETTINGS_KEY)).toBe(true);
  await expect(page.locator('.dial-value summary')).toContainText('Partial');
  await page.locator('.dial-value summary').click();
  await expect(page.locator('.quick-usage-totals')).toContainText('~$6.00');
  await page.getByRole('tab', { name: 'Activity' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Models' })).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('recorded-model');
  await page.keyboard.press('End');
  await expect(page.getByRole('tabpanel')).toContainText('Subscription details');
  await page.keyboard.press('Home');
  await expect(page.getByRole('tab', { name: 'Activity' })).toBeFocused();
});

test('low weekly allowance stays visible in either dial mode and navigation works with the keyboard', async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, theme: 'dark', liveProviders: ['codex'] },
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 95, resetIn: 500000000 }] } },
  });
  await page.goto('/');
  await navigate(page, 'Codex details');
  const warning = page.getByRole('img', { name: 'Very little allowance left' });
  await expect(warning).toBeVisible();
  await page.locator('.dial-toggle').press('Space');
  await expect(page.locator('.dial-toggle')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(warning).toBeVisible();
  const navigation = page.getByRole('button', { name: 'Panel navigation' });
  await navigation.press('Enter');
  const active = page.getByRole('dialog').getByRole('button', { name: 'Codex details' });
  await expect(active).toHaveAttribute('aria-current', 'page');
  expect(await active.evaluate(el => getComputedStyle(el, '::after').content)).toContain('Codex');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Codex options' }).press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Usage dashboard');
});

test('desktop launch opens the connected Codex dial before any clicks and respects later navigation', async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, theme: 'dark', liveProviders: ['claude', 'codex'], remaining: false },
    quotas: { codex: quota }, histories: { codex: history(), claude: history() },
  });
  await page.setViewportSize({ width: 360, height: 660 });
  await page.goto('/index.html#codex');
  await expect(page.getByRole('heading', { level: 1, name: 'Codex' })).toBeVisible();
  await expect(page.locator('.dial-gauge')).toHaveAttribute('aria-valuenow', '31');
  await expect(page.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
  await navigate(page, 'Overview');
  await page.getByRole('button', { name: 'Refresh usage', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await openNavigation(page);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Codex details', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
});

for (const hidden of [true, false]) test(`desktop launch stays on Overview when Codex is ${hidden ? 'hidden' : 'disconnected'}`, async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, enabled: hidden ? ['claude'] : ['claude', 'codex'], liveProviders: hidden ? ['claude', 'codex'] : ['claude'] },
    histories: { claude: history() },
  });
  await page.goto('/index.html#codex');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await openNavigation(page);
  await expect(page.locator('.dial-navigation').getByRole('button', { name: 'Codex details', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
});
