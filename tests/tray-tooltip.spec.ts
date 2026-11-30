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
  const summary = async () => String((await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.summary);
  const warnings = 'Claude: usage lookup failed; OpenCode Go / Go Plus: Unlock saved connection; Claude: cached usage';
  const claude = 'Claude Session 83% left (cached)';
  if (mac) {
    await expect.poll(summary).toBe(`${claude} · ${warnings} · Codex Weekly 27% left · Cursor Monthly 58% left`);
    await page.getByRole('button', { name: 'Codex details' }).click();
    await expect.poll(summary).toMatch(/^Codex Weekly 27% left · Claude: usage lookup failed; OpenCode Go \/ Go Plus: Unlock saved connection/);
  } else {
    await expect.poll(summary).toMatch(new RegExp(`^${warnings} · Claude Session 83% left`));
    expect((await summary()).length).toBeLessThanOrEqual(160);
  }
});
