import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { exportData } from '../src/exportUsage';
import { weeklyRecap } from '../src/recordedWeek';
import { usageCards } from '../src/usageBudget';
import { LEGAL, history, nativeBridge } from './fixtures';

const today = '2027-01-01';

test('the rolling recap respects local date boundaries, ties and the prior seven days', () => {
  const records = { ...history({ today, tokens: 100 }), weeklyTopModel: 'Recent' };
  records.days[0].totalTokens = 1_000_000;
  records.days.at(-7)!.totalTokens = 450;
  records.days.at(-1)!.totalTokens = 450;
  const recap = weeklyRecap(records);
  expect(recap.total).toBe(1400);
  expect(recap.busiest?.date).toBe('2026-12-26');
  expect(recap.model).toBe('Recent');
  expect(recap.change).toBe(1);
});

test('missing history, partial scans and zero baselines do not invent comparative stats', () => {
  const records = { ...history({ today, recordedDays: 3 }), weeklyTopModel: 'Unknown' };
  expect(weeklyRecap(records)).toMatchObject({ total: 300, partial: true, change: undefined, model: undefined });
  expect(weeklyRecap({ ...history({ today }), partial: true })).toMatchObject({ partial: true, change: undefined });
  expect(weeklyRecap(history({ today, recordedDays: 0 })).total).toBeUndefined();
  const quiet = history({ today, tokens: 0 });
  quiet.days.at(-1)!.totalTokens = 15;
  expect(weeklyRecap(quiet).change).toBeUndefined();
});

test('the local seven-day ranking stays out of usage cards and exported history', () => {
  const provider = { id: 'codex' as const, name: 'Codex', plan: '', color: '', initials: '', spendToday: null,
    metrics: [], history: { ...history({ today }), weeklyTopModel: 'private-weekly-ranking' } };
  const cards = usageCards(provider, undefined, new Date(2027, 0, 1, 12).getTime());
  expect(cards).toHaveLength(1);
  expect(JSON.stringify(cards)).not.toContain('private-weekly-ranking');
  const exported = exportData([provider], false).providers[0].history;
  expect(exported).not.toHaveProperty('weeklyTopModel');
  expect(exported?.models).toEqual(provider.history.models);
});

test('recap fits the compact panel, shows exact day totals and restores the dial on exit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  const records = { ...history({ today }), weeklyTopModel: 'weekly-model' };
  records.days.at(-1)!.totalTokens = 800;
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, theme: 'dark', liveProviders: ['codex'] },
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 40, resetIn: 216000000 }] } },
    histories: { codex: records },
  });
  await page.goto('/index.html#codex');
  const dial = page.locator('.dial-gauge');
  await expect(dial).toBeVisible();
  const initial = await dial.boundingBox();
  await page.getByRole('tab', { name: 'Recap' }).click();
  const recap = page.getByRole('region', { name: 'Weekly recap' });
  await expect(recap).toContainText('weekly-model');
  await expect(recap).toContainText('+100%');
  await expect(recap).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: /Dec 31, 2026 · 100 tokens/ }).click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: /Jan 1, 2027 · 800 tokens/ })).toBeFocused();
  const axe = await new AxeBuilder({ page }).include('.weekly-recap').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole('tab', { name: 'Activity' }).click();
  expect((await dial.boundingBox())?.width).toBe(initial?.width);
});

test('a year of local activity is navigable and missing days differ from recorded zeroes', async ({ page }) => {
  const records = history({ today, days: 365, recordedDays: 18 });
  records.days.at(-2)!.totalTokens = 0;
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, theme: 'light', liveProviders: ['codex'], historyDays: 365 },
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 100, resetIn: 3600000 }] } },
    histories: { codex: records },
  });
  await page.goto('/index.html#codex');
  await page.getByRole('tab', { name: 'Recap' }).click();
  await expect(page.getByRole('button', { name: /Dec 31, 2026 · 0 tokens/ })).toBeVisible();
  await page.getByRole('button', { name: 'Earlier weeks' }).click();
  const selected = page.getByRole('group', { name: 'Daily token heatmap' }).getByRole('button', { pressed: true });
  await expect(selected).toHaveAccessibleName(/Not recorded/);
  await selected.press('Home');
  await expect(selected).toHaveAccessibleName(/Jan 2, 2026/);
  await expect(page.getByRole('button', { name: 'Earlier weeks' })).toBeDisabled();
  await selected.press('End');
  await expect(selected).toHaveAccessibleName(/Jan 1, 2027/);
  await expect(page.getByRole('button', { name: 'Later weeks' })).toBeDisabled();
});
