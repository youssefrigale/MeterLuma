import { expect, test } from '@playwright/test';
import { dailyBudget, usageCards } from '../src/usageBudget';
import { LEGAL, history, lastExport, nativeBridge } from './fixtures';
import type { Provider } from '../src/model';

test.use({ timezoneId: 'UTC' });

const hour = 3_600_000;
const noon = new Date(2027, 0, 5, 12).getTime();
const weekly = { label: 'Weekly', usedPercent: 40, resetAt: noon + 60 * hour };
const provider: Provider = {
  id: 'codex', name: 'Private name', accountLabel: 'secret@example.org', plan: 'Private plan',
  color: '', initials: '', spendToday: 999, metrics: [weekly],
};

test('today uses just the hours before local midnight and never exceeds the remaining allowance', () => {
  expect(dailyBudget(weekly, noon)).toBe(12);
  expect(dailyBudget({ ...weekly, label: 'Monthly', resetAt: noon + 120 * hour }, noon)).toBe(6);
  expect(dailyBudget({ ...weekly, resetAt: noon + hour }, noon)).toBe(60);
  expect(dailyBudget({ ...weekly, usedPercent: 100 }, noon)).toBe(0);
});

test('unknown, expired or short windows have no daily recommendation', () => {
  for (const resetAt of [null, noon, noon - hour, noon + 200 * hour]) {
    expect(dailyBudget({ ...weekly, resetAt }, noon)).toBeUndefined();
  }
  expect(dailyBudget({ ...weekly, label: 'Session' }, noon)).toBeUndefined();
});

test('only safe usage fields reach the renderer and partial weeks are excluded', () => {
  const records = history({ days: 10, tokens: 457, today: '2027-01-05' });
  const cards = usageCards({ ...provider, history: records }, weekly, noon);
  expect(cards).toEqual([
    { brand: 'Codex', kind: 'limit', window: 'Weekly', left: 60 },
    { brand: 'Codex', kind: 'tokens', days: Array(7).fill(457), start: '2026-12-30', end: '2027-01-05' },
  ]);
  for (const historyData of [{ ...records, partial: true }, history({ recordedDays: 6, today: '2027-01-05' }), history({ today: '2027-01-04' })]) {
    expect(usageCards({ ...provider, cached: true, history: historyData }, weekly, noon)).toEqual([]);
  }
});

test('an expired or cached provider cannot offer a current allowance card', () => {
  expect(usageCards({ ...provider, cached: true }, weekly, noon)).toEqual([]);
  expect(usageCards(provider, weekly, weekly.resetAt)).toEqual([]);
  expect(usageCards(provider, { ...weekly, label: 'private plan name' }, noon)).toEqual([]);
  expect(usageCards({ id: 'unknown@example.org' }, weekly, noon)).toEqual([]);
});

test('save exports the reviewed square PNG and the user can switch to a seven-day recap', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await page.clock.setFixedTime(new Date('2027-01-05T12:00:00Z'));
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, theme: 'dark', liveProviders: ['codex'], remaining: false },
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 40, resetIn: 60 * hour }] } },
    histories: { codex: history({ today: '2027-01-05' }) },
  });
  await page.goto('/index.html#codex');
  const budget = page.getByRole('button', { name: /Today’s budget/ });
  await expect(budget).toContainText('12%');
  await budget.click();
  await expect(page.getByText(/Suggested share/)).toBeVisible();
  await budget.click();
  await page.getByRole('button', { name: 'Share card' }).click();
  const dialog = page.getByRole('dialog');
  const preview = dialog.getByRole('img', { name: /Codex.*60% left/ });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty('naturalWidth', 1080);
  await expect(preview).toHaveJSProperty('naturalHeight', 1080);
  expect(await lastExport(page, 'png')).toBe('');
  await dialog.getByRole('button', { name: 'Save PNG' }).click();
  await expect(dialog.getByText('PNG saved')).toBeVisible();
  expect('data:image/png;base64,' + await lastExport(page, 'png')).toBe(await preview.getAttribute('src'));
  await dialog.getByRole('button', { name: 'Tokens' }).click();
  await expect(dialog.getByRole('img', { name: /700 tokens/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
