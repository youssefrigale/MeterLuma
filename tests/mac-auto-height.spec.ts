import { navigate } from './navigation';
import { test, expect } from '@playwright/test';
import { LEGAL, history, nativeBridge, nativeCalls } from './fixtures';

test.use({ viewport: { width: 360, height: 440 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15' });

for (const availableHeight of [600, 1200]) test(`Mac content fits automatically within a ${availableHeight}-point screen`, async ({ page }, testInfo) => {
  // Native window resizing is the system boundary; apply its result to the browser viewport.
  await page.exposeFunction('resizeNativePanel', async (height: number) => page.setViewportSize({ width: 360, height: Math.min(availableHeight, height) }));
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, claudeLive: true, theme: 'dark', liveProviders: ['claude', 'codex'] },
    quotas: {
      claude: { plan: 'Team', metrics: [{ label: 'Session', usedPercent: 24, resetIn: 3_600_000 }, { label: 'Weekly', usedPercent: 12, resetIn: 4 * 86_400_000 }] },
      codex: { metrics: [{ label: 'Weekly', usedPercent: 31, resetIn: 86_400_000 }] },
    },
    histories: { claude: history({ cost: .1, models: Array.from({ length: 8 }, (_, index) => ({ name: `model-${index + 1}`, share: 1 / 8 })) }) },
  });
  const overflow = () => page.locator('.quick-scroll').evaluate(element => element.scrollHeight - element.clientHeight);
  await page.goto('/');
  await navigate(page, 'Claude details');
  await expect(page.getByRole('progressbar', { name: 'Claude Weekly remaining', exact: true })).toBeVisible();
  await expect.poll(overflow).toBeLessThanOrEqual(1);
  await expect(page.locator('.dial-value summary')).toBeInViewport({ ratio: 1 });
  await page.getByRole('tab', { name: 'Models' }).click();
  await expect(page.locator('.quick-more-models summary')).toBeVisible();
  const collapsedHeight = await page.locator('.quick-content').evaluate(el => el.scrollHeight);
  await page.locator('.quick-more-models summary').click();
  await expect.poll(() => page.locator('.quick-content').evaluate(el => el.scrollHeight)).toBeGreaterThan(collapsedHeight);
  if (availableHeight === 600) await page.getByText('model-8', { exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByText('model-8', { exact: true })).toBeInViewport({ ratio: 1 });
  await page.getByRole('tab', { name: 'Activity' }).click();
  await page.locator('.dial-value > summary').click();
  if (availableHeight === 600) {
    await expect.poll(() => page.viewportSize()!.height).toBe(availableHeight);
    await expect.poll(overflow).toBeGreaterThan(1);
  } else {
    await expect.poll(overflow).toBeLessThanOrEqual(1);
    await expect(page.locator('.dial-value > p')).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByRole('button', { name: /^MeterLuma .+ options$/ })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath(`claude-auto-height-${availableHeight}.png`) });
  const expanded = page.viewportSize()!.height;
  await navigate(page, 'Overview');
  await expect.poll(() => page.viewportSize()!.height).toBeLessThan(expanded);
  await expect.poll(overflow).toBeLessThanOrEqual(1);
  expect((await nativeCalls(page)).filter(call => call.command === 'resize_quick').length).toBeLessThan(30);
});

// Settings keeps a fixed 850-point height and scrolls inside; other pages fit their content (owner decision, reaffirmed 2026-11-08).
for (const availableHeight of [600, 1200]) test(`Mac Settings alone uses a fixed scrolling height on a ${availableHeight}-point screen`, async ({ page }, testInfo) => {
  await page.exposeFunction('resizeNativePanel', async (height: number) => page.setViewportSize({ width: 360, height: Math.min(availableHeight, height) }));
  await nativeBridge(page, { settings: { legalVersion: LEGAL, liveProviders: ['codex'], enabled: ['codex'] }, quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 30, resetIn: 86_400_000 }] } } });
  await page.goto('/');
  await navigate(page, 'Settings');
  const settingsHeight = Math.min(availableHeight, 850);
  await expect.poll(() => page.viewportSize()!.height).toBe(settingsHeight);
  const content = page.locator('.quick-scroll');
  expect(await content.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  await expect(page.getByRole('button', { name: /^MeterLuma .+ options$/ })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath(`settings-fixed-height-${availableHeight}.png`) });
  await content.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(page.locator('.settings-group > section').last()).toBeInViewport({ ratio: 1 });
  expect(page.viewportSize()!.height).toBe(settingsHeight);
  await expect(page.getByRole('button', { name: /^MeterLuma .+ options$/ })).toBeInViewport({ ratio: 1 });
  await navigate(page, 'Connections');
  await expect.poll(() => page.viewportSize()!.height).toBeLessThan(settingsHeight);
  const compactConnectionsHeight = page.viewportSize()!.height;
  await page.locator('.profile-accounts summary').click();
  await expect.poll(() => page.viewportSize()!.height).toBeGreaterThan(compactConnectionsHeight);
  await page.locator('.profile-accounts summary').click();
  await expect.poll(() => page.viewportSize()!.height).toBe(compactConnectionsHeight);
  await navigate(page, 'Settings');
  await expect.poll(() => page.viewportSize()!.height).toBe(settingsHeight);
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeInViewport({ ratio: 1 });
  expect(await content.evaluate(element => element.scrollTop)).toBe(0);
});