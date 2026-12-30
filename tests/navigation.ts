import type { Page } from '@playwright/test';

export async function openNavigation(page: Page) {
  const menu = page.locator('.dial-navigation');
  if (!await menu.isVisible()) await page.locator('.dial-switcher').click();
  await menu.waitFor();
  return menu;
}

export async function navigate(page: Page, name: string | RegExp) {
  const menu = await openNavigation(page);
  await menu.getByRole('button', { name, exact: true }).click();
}
