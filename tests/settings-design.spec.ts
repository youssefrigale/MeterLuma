import { test, expect } from '@playwright/test';
import { LEGAL, nativeBridge, SETTINGS_KEY } from './fixtures';

test('Settings keeps navigation visible, tracks scrolling and preserves edits across sections', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, liveProviders: ['codex'] },
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 17, resetIn: 86400000 }] } },
  });
  await page.goto('/index.html#codex');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Panel navigation').click();
  await button('Settings').click();
  await expect(page.locator('.quick-rail')).toBeHidden();
  const header = page.locator('.settings-top');
  const scroll = page.locator('.quick-scroll');
  const initial = await header.boundingBox();
  const saved = () => page.evaluate(key => localStorage.getItem(key), SETTINGS_KEY);
  const before = await saved();
  await expect(button('General')).toHaveAttribute('aria-current', 'location');
  const letter = page.getByLabel('Shortcut letter', { exact: true });
  await letter.fill('J');
  for (const group of ['Usage', 'Providers', 'Tools', 'General']) {
    await button(group).press('Enter');
    await expect(button(group)).toHaveAttribute('aria-current', 'location');
    await expect(page.locator('#settings-' + group.toLowerCase() + ' h2').first()).toBeInViewport({ ratio: 1 });
    expect(await header.boundingBox()).toEqual(initial);
    await expect(page.locator('.quick-footer')).toBeInViewport({ ratio: 1 });
  }
  await expect(letter).toHaveValue('J');
  expect(await saved()).toEqual(before);
  await scroll.evaluate(element => element.scrollTo(0, element.scrollHeight));
  await expect(button('Tools')).toHaveAttribute('aria-current', 'location');
  await button('Panel navigation').click();
  await button('Codex details').click();
  await expect(page.locator('.dial-gauge')).toBeVisible();
});
