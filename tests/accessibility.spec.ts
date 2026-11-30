import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';


test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('meterluma.settings.v2')) localStorage.setItem('meterluma.settings.v2', JSON.stringify({ demo: true }));
  });
});
for (const theme of ['dark', 'light'] as const) {
test(`${theme} compact tray panel and Options have no accessibility violations`, async ({ page }) => {
  // Each theme runs ten full accessibility scans across the panel and its dialogs.
  test.slow();
  await page.setViewportSize({ width: 360, height: 660 });
  await page.addInitScript(theme => localStorage.setItem('meterluma.settings.v2', JSON.stringify({ theme, demo: true })), theme);
  await page.goto('/');
  for (const open of [false, true]) {
    if (open) await page.getByRole('button', { name: /^MeterLuma .+ options$/ }).click();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
  }
  await page.keyboard.press('Escape');
  for (const name of ['Claude details', 'Costs', 'Connections', 'Settings', 'Help']) {
    await page.getByRole('button', { name, exact: true }).click();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
  }
  for (const [view, dialog] of [['Connections', 'Connect Cursor'], ['Help', 'View license'], ['Help', 'Reset preferences']]) {
    await page.getByRole('button', { name: view, exact: true }).click();
    await page.getByRole('button', { name: dialog, exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
}
