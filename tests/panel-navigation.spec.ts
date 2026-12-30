import { test, expect } from '@playwright/test';
import { nativeBridge, LEGAL, history } from './fixtures';
import { navigate } from './navigation';

test('all pages keep the switcher and footer accessible while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 440 });
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, liveProviders: ['codex'], enabled: ['codex'] },
    histories: { codex: history({ cost: 7 }) },
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 20, resetIn: 3600000 }] } },
  });
  await page.goto('/index.html#codex');
  const switcher = page.getByRole('button', { name: 'Panel navigation' });
  for (const [name, title] of [['Overview', 'Overview'], ['Costs', 'Cost'], ['Connections', 'Connections'], ['Help', 'About MeterLuma'], ['Settings', 'Settings'], ['Codex details', 'Codex']]) {
    await navigate(page, name);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('.quick-rail')).toHaveCount(0);
    const header = await switcher.boundingBox();
    await page.locator('.quick-scroll').evaluate(sc => sc.scrollTo(0, sc.scrollHeight));
    expect(await switcher.boundingBox()).toEqual(header);
    await expect(switcher).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.quick-footer')).toBeInViewport({ ratio: 1 });
  }
});

test('Overview opens the profile matching the logo without changing card expansion', async ({ page }) => {
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, liveProviders: ['codex'], enabled: ['codex'], profiles: [{ key: 'work', providerId: 'codex', label: 'Work', directory: '/fixture/work' }] },
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 25, resetIn: 3600000 }] } },
  });
  await page.goto('/');
  const work = page.getByRole('button', { name: 'Codex · Work details', exact: true });
  await work.press('Enter');
  await expect(page.locator('.quick-account-picker [role=combobox]')).toHaveText('Work');
  await navigate(page, 'Overview');
  await expect(page.getByRole('button', { name: 'Expand Codex · Work overview card' })).toHaveAttribute('aria-expanded', 'false');
});
