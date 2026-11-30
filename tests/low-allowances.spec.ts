import { expect, test } from '@playwright/test';
import { history, LEGAL, nativeBridge } from './fixtures';

const limit = (label: string, usedPercent: number) => ({ label, usedPercent, resetIn: 3_600_000 });
const connection = (id: string, label: string) => ({ id, label, consentVersion: 1 });

test('low allowances rank each account’s tightest window and open the selected account', async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, enabled: ['cursor', 'codex'], liveProviders: ['codex', 'cursor'], providerOrder: ['cursor', 'codex'],
      profiles: [{ key: 'work', providerId: 'codex', label: 'Work', directory: '/synthetic/work' }], additionalConnections: [connection('opencode', 'Team')] },
    quotas: { codex: { metrics: [limit('Session', 79), limit('Weekly', 91)] }, cursor: { metrics: [limit('Monthly', 91)] } },
    histories: { codex: history() },
    additional: { opencode: { metrics: [{ label: 'Weekly', usedPercent: 100, resetAt: null }] } },
  });
  await page.goto('/');
  const shortlist = page.getByRole('region', { name: 'Low allowances' });
  const accounts = shortlist.getByRole('button');
  await expect(accounts).toHaveCount(3);
  await expect(accounts.nth(0)).toHaveAccessibleName(/OpenCode Go \/ Go Plus · Team Weekly 0% left/);
  await expect(accounts.nth(1)).toHaveAccessibleName(/Cursor Monthly.*9% left/);
  await expect(accounts.nth(2)).toHaveAccessibleName(/Codex · Default profile Weekly.*9% left/);
  await shortlist.getByText('Other accounts (1)').click();
  await accounts.nth(3).focus();
  await accounts.nth(3).press('Enter');
  await expect(page.getByRole('heading', { name: 'Codex', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Local account' })).toHaveText('Work');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Expand Codex · Work' })).toHaveAttribute('aria-expanded', 'false');
  await accounts.first().click();
  await expect(page.getByRole('heading', { name: 'OpenCode Go / Go Plus', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Codex details' }).click();
  await expect(page.getByRole('combobox', { name: 'Local account' })).toHaveText('Work');
});

test('only fresh live quota windows at or below 25% appear, including when a reading expires on screen', async ({ page }) => {
  const start = new Date('2030-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(+start + 1000));
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, enabled: ['cursor', 'codex'], liveProviders: ['cursor', 'codex'], additionalConnections: [connection('zed', 'Zed'), connection('opencode', 'Team'), connection('kiro', 'Kiro')] },
    quotas: { codex: { metrics: [limit('Weekly', 74.99), { ...limit('Session', 90), resetIn: -1 }] }, cursor: { metrics: [{ ...limit('Monthly', 75), resetIn: 4000 }] } },
    histories: { codex: history() },
    additional: {
      zed: { metrics: [{ label: 'Monthly', usedPercent: 98, resetAt: null }], fetchedAt: +start + 1000 - 600_000 + 8000 },
      opencode: { metrics: [{ label: 'Monthly', usedPercent: 99, resetAt: null }], cached: true },
      kiro: { metrics: [{ label: 'Monthly', usedPercent: 99, resetAt: null }] },
    },
  });
  await page.goto('/');
  const shortlist = page.getByRole('region', { name: 'Low allowances' });
  await expect(shortlist.getByRole('button')).toHaveCount(2);
  await expect(shortlist.getByRole('button').nth(1)).toHaveAccessibleName(/Cursor Monthly.*25% left/);
  await page.clock.runFor(4100);
  await expect(shortlist.getByRole('button')).toHaveCount(1);
  await expect(shortlist.getByRole('button')).toHaveAccessibleName(/Zed Monthly 2% left/);
  await page.clock.runFor(4000);
  await expect(shortlist).toHaveCount(0);
});
