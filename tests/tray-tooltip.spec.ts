import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { history, LEGAL, nativeBridge, nativeCalls } from './fixtures';

for (const mac of [true, false]) test(`${mac ? 'Mac' : 'Windows'} tooltip keeps readings and warnings in platform order`, async ({ page }) => {
  await page.addInitScript(mac => Object.defineProperty(navigator, 'userAgent', { value: mac ? 'Mozilla/5.0 (Macintosh)' : 'Mozilla/5.0 (Windows NT 10.0)' }), mac);
  await nativeBridge(page, {
    settings: { legalVersion: LEGAL, claudeLive: true, liveProviders: ['claude', 'codex', 'cursor'], additionalConnections: [{ id: 'opencode', label: 'OpenCode Go / Go Plus', consentVersion: 1 }] },
    quotas: {
      claude: { error: { code: 'rate_limited', message: 'Temporarily unavailable' }, retryIn: 60_000, snapshot: { metrics: [{ label: 'Session', usedPercent: 17, resetIn: 300_000 }] } },
      codex: { metrics: [{ label: 'Weekly', usedPercent: 73, resetIn: 300_000 }] },
      cursor: { metrics: [{ label: 'Monthly', usedPercent: 42, resetIn: 300_000 }] },
    },
    additional: { opencode: { error: 'Saved connection is locked. Open Connections and choose Unlock saved connection.' } },
    histories: { claude: history(), codex: history() },
  });
  await page.goto('/');
  const tray = async () => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args;
  const summary = async () => String((await tray())?.summary);
  const warnings = 'Claude: usage lookup failed; OpenCode Go / Go Plus: Unlock saved connection; Claude: cached usage';
  const claude = 'Claude Session 83% left (cached)';
  if (mac) {
    await expect.poll(summary).toBe(`${claude} · ${warnings} · Codex Weekly 27% left · Cursor Monthly 58% left`);
    await page.getByRole('button', { name: 'Codex details' }).click();
    await expect.poll(summary).toMatch(/^Codex Weekly 27% left · Claude: usage lookup failed; OpenCode Go \/ Go Plus: Unlock saved connection/);
  } else {
    await expect.poll(summary).toMatch(new RegExp(`^${warnings} · Claude Session 83% left`));
    expect((await summary()).length).toBeLessThanOrEqual(160);
    const claudeGlyph = (await tray())?.windowsIcon;
    expect(claudeGlyph).toHaveLength(32 * 32 * 4);
    await page.getByRole('button', { name: 'Codex details' }).click();
    await expect.poll(async () => (await tray())?.status).toMatchObject({ provider: 'codex', remaining: 27 });
    const codexGlyph = (await tray())?.windowsIcon as number[];
    expect(codexGlyph).toHaveLength(32 * 32 * 4);
    expect(codexGlyph).not.toEqual(claudeGlyph);
    // Windows tray logos occupy most of the slot without a filled tile.
    const alphaAt = (x: number, y: number) => codexGlyph[(y * 32 + x) * 4 + 3];
    expect(alphaAt(3, 3)).toBe(0);
    const inkColumns = Array.from({ length: 32 }, (_, x) => x).filter(x =>
      Array.from({ length: 32 }, (_, y) => y).some(y => alphaAt(x, y) > 127));
    expect(inkColumns.length).toBeGreaterThanOrEqual(28);
    // Compare the actual native tray payload with the approved Mac menu-bar silhouette.
    const macPng = readFileSync(new URL('../src-tauri/icons/providers/codex.png', import.meta.url)).toString('base64');
    const expectedAlpha = await page.evaluate(async (png) => {
      const artwork = new Image();
      artwork.src = 'data:image/png;base64,' + png;
      await artwork.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const context = canvas.getContext('2d')!;
      context.imageSmoothingQuality = 'high';
      context.drawImage(artwork, 1, 1, 30, 30);
      return Array.from(context.getImageData(0, 0, 32, 32).data).filter((_, index) => index % 4 === 3);
    }, macPng);
    expect(codexGlyph.filter((_, index) => index % 4 === 3)).toEqual(expectedAlpha);
  }
});
