import { test, expect } from '@playwright/test';
import { LEGAL, nativeBridge, history } from './fixtures';
import { additionalCatalog } from '../src/additional/model';

const catalog = additionalCatalog.filter(provider => provider.state === 'ready');
const metrics = [{ label: 'Weekly', usedPercent: 32, resetIn: 360000000 }];

test('switching providers keeps the dial, logo, navigation and correct account details together', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, claudeLive: true, theme: 'dark', liveProviders: ['claude', 'codex', 'cursor'] },
    quotas: { codex: { plan: 'prolite', metrics }, claude: { plan: 'Team', metrics: [{ label: 'Session', usedPercent: 7, resetIn: 6000000 }, ...metrics] },
      cursor: { plan: 'Pro', metrics: [{ label: 'Monthly', usedPercent: 21, resetIn: 86400000 }] } },
    histories: { claude: history(), codex: history() },
  });
  await page.goto('/index.html#codex');
  for (const [name, label, plan] of [['Claude', 'Weekly', 'Team'], ['Cursor', 'Monthly', 'Pro'], ['Codex', 'Weekly', 'Pro 5x']]) {
    await page.getByRole('button', { name: 'Panel navigation' }).click();
    await page.getByRole('button', { name: name + ' details' }).click();
    await expect(page.locator('.dial-switcher img').first()).toHaveAttribute('data-provider', name.toLowerCase());
    await expect(page.locator('.dial-gauge')).toHaveAccessibleName(name + ' ' + label + ' remaining');
    await expect(page.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.quick-plan')).toHaveText(plan);
    await expect(page.locator('.quick-rail')).toBeHidden();
    if (name === 'Claude') await expect(page.getByRole('progressbar', { name: 'Claude Session remaining' })).toHaveAttribute('aria-valuenow', '93');
    await page.getByRole('tab', { name: 'Plan' }).click();
    if (name !== 'Codex') await expect(page.locator('.provider-plan')).toContainText(plan);
    await page.getByRole('button', { name: name + ' options' }).click();
    await expect(page.getByRole('dialog')).toContainText('Usage dashboard');
    await page.keyboard.press('Escape');
  }
});

test('all ready catalog providers use the same switcher and show only the reading they supply', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 360, height: 660 });
  const additionalConnections = catalog.map(({ id, name }) => ({ id, label: name, consentVersion: 1 }));
  const additional = Object.fromEntries(catalog.map(({ id, name, readingKind }) => [id, {
    name, plan: 'Example',
    metrics: readingKind === 'quota' ? [{ label: 'Session', usedPercent: 19, resetAt: null }] : [],
    amounts: readingKind === 'quota' ? [] : [{ label: 'Today', value: 125, currency: readingKind === 'amount' ? 'USD' : null, unit: readingKind === 'history' ? 'tokens' : '' }],
  }]));
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: ['codex'], liveProviders: ['codex'], additionalConnections }, quotas: { codex: { metrics } }, additional });
  await page.goto('/index.html#codex');
  for (const { name, readingKind } of catalog) {
    await page.getByRole('button', { name: 'Panel navigation' }).click();
    await page.getByRole('button', { name: name + ' details', exact: true }).click();
    await expect(page.locator('.quick-header h1')).toHaveText(name);
    await expect(page.locator('.dial-switcher .additional-logo')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.dial-gauge')).toHaveCount(readingKind === 'quota' ? 1 : 0);
    if (readingKind === 'quota') await expect(page.locator('.dial-gauge')).toHaveAttribute('aria-valuenow', '81');
    else await expect(page.locator('.dial-amount')).toContainText(readingKind === 'amount' ? 'USD 125.00' : '125 tokens');
    expect(await page.locator('.quick-scroll').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.getByRole('tab', { name: 'Plan' }).click();
    await expect(page.locator('.provider-plan')).toContainText(name);
  }
});
