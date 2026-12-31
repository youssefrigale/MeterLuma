import { navigate } from './navigation';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { LEGAL, nativeBridge, nativeCalls, countCalls, holdNative, releaseNative, SETTINGS_KEY } from './fixtures';

const HISTORY = 'meterluma.notification-history.v1';
const now = new Date('2026-10-27T10:00:00Z');
const preferences: import('../src/notificationPreferences').NotificationPreferences = { enabled: true, low: true, thresholds: true, pace: false, resetMinutes: 0 };
const settings = { legalVersion: LEGAL, enabled: ['codex'], liveProviders: ['codex'] };

test('notification actions align with the settings labels and expand by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await nativeBridge(page, { settings: { ...settings, notifications: preferences }, notificationPermission: 'authorized' });
  await page.goto('/'); await navigate(page, 'Settings');
  const section = page.getByRole('region', { name: 'Desktop notifications' });
  for (const theme of ['dark', 'light']) {
    await page.getByRole('button', { name: `${theme} theme`, exact: true }).click();
    const check = section.getByRole('button', { name: 'Check notification settings again' });
    const history = section.locator('summary');
    await expect(page.locator('.dial-view')).toHaveCSS('background-image', 'none');
    for (const row of [section.getByRole('button', { name: 'Send test notification' }), check, history]) {
      await expect(row).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(row).toHaveCSS('padding-inline-start', '0px');
      expect((await row.boundingBox())!.x).toBeCloseTo((await section.locator('.quick-check').first().boundingBox())!.x, 0);
    }
    await expect(history.locator('svg')).toBeVisible();
    await history.press('Enter');
    await expect(section.getByRole('button', { name: 'Clear notification history' })).toBeVisible();
    await history.press('Enter');
    await expect(section.getByRole('button', { name: 'Clear notification history' })).toBeHidden();
  }
});

test('a manual preview works with alerts off, without account data, history or duplicate sends', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] }, notificationPermission: 'authorized' });
  await page.goto('/'); await navigate(page, 'Settings');
  const button = page.getByRole('button', { name: 'Send test notification' });
  await expect(button).toBeEnabled();
  await holdNative(page);
  await button.press('Enter');
  const pending = page.getByRole('button', { name: 'Sending test…' });
  await expect(pending).toBeDisabled();
  await pending.evaluate(button => (button as HTMLButtonElement).click());
  await releaseNative(page);
  await expect(page.getByRole('button', { name: 'Test notification sent' })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: 'Send usage notifications' })).not.toBeChecked();
  expect((await nativeCalls(page)).filter(call => call.command === 'send_test_notification').map(call => call.args)).toEqual([{}]);
  expect(await countCalls(page, 'request_notification_permission')).toBe(0);
  expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
  expect(await page.evaluate(key => localStorage.getItem(key), HISTORY)).toBeNull();
});

for (const result of ['authorized', 'denied'] as const) test(`a test prompts only on demand and respects ${result} permission`, async ({ page }) => {
  await nativeBridge(page, { settings, notificationPermission: 'not_determined', requestedNotificationPermission: result });
  await page.goto('/'); await navigate(page, 'Settings');
  const button = page.getByRole('button', { name: 'Send test notification' });
  await expect(button).toBeEnabled();
  expect(await countCalls(page, 'request_notification_permission')).toBe(0);
  await button.click();
  if (result === 'authorized') await expect(page.getByRole('button', { name: 'Test notification sent' })).toBeVisible();
  else {
    await expect(page.getByRole('button', { name: 'Open System Settings', exact: true })).toBeVisible();
    await expect(button).toBeDisabled();
  }
  expect(await countCalls(page, 'request_notification_permission')).toBe(1);
  expect(await countCalls(page, 'send_test_notification')).toBe(result === 'authorized' ? 1 : 0);
  await expect(page.getByRole('checkbox', { name: 'Send usage notifications' })).not.toBeChecked();
});

test('a failed preview can be retried and does not pause real notifications', async ({ page }) => {
  await nativeBridge(page, { settings, notificationPermission: 'authorized', notificationError: true,
    quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 95, resetIn: 3_600_000 }] } } });
  await page.goto('/'); await navigate(page, 'Settings');
  const button = page.getByRole('button', { name: 'Send test notification' });
  await button.click();
  await expect(page.getByText(/Couldn’t send the test/)).toBeVisible();
  await expect(button).toBeEnabled();
  expect(await page.evaluate(key => localStorage.getItem(key), HISTORY)).toBeNull();
  await page.getByRole('checkbox', { name: 'Send usage notifications' }).check();
  await expect.poll(() => countCalls(page, 'queue_usage_notification')).toBe(1);
});

test('notifications require a separate opt-in, exclude account labels, group thresholds and survive reload without replay', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await page.clock.setFixedTime(now);
  await nativeBridge(page, { settings: { ...settings, profiles: [{ key: 'PRIVATE_PROFILE', providerId: 'codex', label: 'PRIVATE_ACCOUNT', directory: '/PRIVATE_PATH' }], alerts: [{ key: 'private_rule', providerId: 'codex', threshold: 80, enabled: true }] }, notificationPermission: 'authorized', quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 95, resetIn: 3_600_000 }] } } });
  await page.goto('/'); await navigate(page, 'Settings');
  const section = page.getByRole('region', { name: 'Desktop notifications' });
  const enabled = section.getByRole('checkbox', { name: 'Send usage notifications', exact: true });
  await expect(enabled).toBeEnabled(); await expect(enabled).not.toBeChecked();
  expect(await countCalls(page, 'request_notification_permission')).toBe(0); expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
  await enabled.check();
  await expect.poll(() => countCalls(page, 'queue_usage_notification')).toBe(1);
  const queued = (await nativeCalls(page)).find(call => call.command === 'queue_usage_notification')!.args;
  expect(JSON.stringify(queued)).not.toMatch(/PRIVATE_|private_rule/);
  expect(queued.notices).toEqual([expect.objectContaining({ providerId: 'codex', metricLabel: 'Weekly', kind: 'low' }), expect.objectContaining({ providerId: 'codex', metricLabel: 'Weekly', kind: 'low' })]);
  for (const theme of ['dark', 'light']) {
    await page.getByRole('button', { name: `${theme} theme`, exact: true }).click();
    await section.scrollIntoViewIfNeeded(); await section.screenshot({ path: testInfo.outputPath(`notification-settings-${theme}.png`) });
    expect((await new AxeBuilder({ page }).include('section[aria-label="Desktop notifications"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  }
  const stored = await page.evaluate(key => localStorage.getItem(key), HISTORY);
  expect(stored).not.toMatch(/PRIVATE_|private_rule|Weekly|codex/);
  await page.getByRole('button', { name: /^Next update in \d+m, refresh now$/ }).click();
  expect(await countCalls(page, 'queue_usage_notification')).toBe(1);
  await page.reload(); await navigate(page, 'Settings');
  await expect(enabled).toBeChecked(); await expect(page.getByRole('button', { name: 'Refresh usage', exact: true })).toBeEnabled();
  expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
  await enabled.uncheck();
  expect((await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), SETTINGS_KEY)).notifications.enabled).toBe(false);
});

for (const permission of ['denied', 'unsupported', 'unavailable'] as const) test(`${permission} notification permission never enables the notification preference`, async ({ page }) => {
  await nativeBridge(page, { settings, notificationPermission: permission, requestedNotificationPermission: permission });
  await page.goto('/'); await navigate(page, 'Settings');
  const enabled = page.getByRole('checkbox', { name: 'Send usage notifications', exact: true });
  await expect(page.getByRole('button', { name: 'Send test notification' })).toBeDisabled();
  if (permission === 'denied') {
    await expect(enabled).toBeEnabled(); await enabled.click();
    await expect(page.getByText('Notifications are not allowed. Enable MeterLuma in system notification settings, then check again.')).toBeVisible();
    await page.getByRole('button', { name: 'Open System Settings', exact: true }).click();
    expect(await countCalls(page, 'open_notification_settings')).toBe(1);
  } else {
    await expect(enabled).toBeDisabled();
    await expect(page.getByRole('region', { name: 'Desktop notifications' })).toContainText('System notification settings are unavailable.');
  }
  await expect(enabled).not.toBeChecked(); expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
});

test('a permission prompt is requested only after the enable action, and a refusal keeps notifications off', async ({ page }) => {
  await nativeBridge(page, { settings, notificationPermission: 'not_determined', requestedNotificationPermission: 'denied' });
  await page.goto('/'); await navigate(page, 'Settings');
  expect(await countCalls(page, 'request_notification_permission')).toBe(0);
  const enabled = page.getByRole('checkbox', { name: 'Send usage notifications', exact: true });
  await expect(enabled).toBeEnabled(); await enabled.click();
  await expect.poll(() => countCalls(page, 'request_notification_permission')).toBe(1);
  await expect(enabled).not.toBeChecked(); expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
});

test('invalid local history pauses notifications; clearing it explicitly allows another attempt', async ({ page }) => {
  await nativeBridge(page, { settings: { ...settings, notifications: preferences }, notificationPermission: 'authorized', quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 95, resetIn: 3_600_000 }] } } });
  await page.addInitScript(key => localStorage.setItem(key, '{"corrupt":true}'), HISTORY);
  await page.goto('/'); await navigate(page, 'Settings');
  await expect(page.getByText(/Notification history could not be read or saved/)).toBeVisible();
  expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
  await page.getByText('Notification history', { exact: true }).click();
  await page.getByRole('button', { name: 'Clear notification history', exact: true }).click();
  await expect.poll(() => countCalls(page, 'queue_usage_notification')).toBe(1);
});

test('a rejected OS request pauses delivery and its reserved attempt is not replayed after restart', async ({ page }) => {
  await page.clock.setFixedTime(now);
  await nativeBridge(page, { settings: { ...settings, notifications: preferences }, notificationPermission: 'authorized', notificationError: true, quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 95, resetIn: 3_600_000 }] } } });
  await page.goto('/'); await navigate(page, 'Settings');
  await expect(page.getByText(/macOS did not accept the usage notification/)).toBeVisible();
  expect(await countCalls(page, 'queue_usage_notification')).toBe(1);
  await page.reload(); await navigate(page, 'Settings');
  await expect(page.getByRole('checkbox', { name: 'Send usage notifications', exact: true })).toBeChecked();
  expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
});

test('notification readings reject cached, stale, expired, future and history-only data, including additional warnings', async ({ page }) => {
  await page.goto('/');
  const readings = await page.evaluate(async () => {
    const path = '/src/notificationPolicy.ts'; const { notificationReadings } = await import(path) as typeof import('../src/notificationPolicy');
    const modelPath = '/src/model.ts'; const { defaults } = await import(modelPath) as typeof import('../src/model');
    const now = Date.now();
    const base: import('../src/model').Provider = { id: 'codex', name: 'Codex', plan: '', color: '', initials: '', spendToday: null, fetchedAt: now, metrics: [{ label: 'Weekly', usedPercent: 95, resetAt: now + 60_000 }] };
    const core = [base, { ...base, cached: true }, { ...base, historyOnly: true }, { ...base, quotaState: 'rate_limited' as const }, { ...base, fetchedAt: now + 1 }, { ...base, fetchedAt: now - 660_000 }, { ...base, metrics: [{ ...base.metrics[0], resetAt: now }] }, { ...base, metrics: [{ ...base.metrics[0], usedPercent: NaN }] }];
    const additional = [{ id: 'zed', label: 'PRIVATE_LABEL', loading: false, snapshot: { id: 'zed', name: 'Zed', plan: null, amounts: [], metrics: base.metrics, fetchedAt: now, cached: false, notice: null, warning: true } }];
    return notificationReadings({ ...defaults, enabled: ['codex'], liveProviders: ['codex'], additionalConnections: [{ id: 'zed', label: 'Zed', consentVersion: 1 }] }, core, additional, now);
  });
  expect(readings).toHaveLength(1); expect(readings[0]).toMatchObject({ providerId: 'codex', label: 'Weekly', usedPercent: 95 });
});

test('pace uses a quiet initial baseline, deduplicates worsening episodes, and allows a later recovery episode', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] } });
  await page.goto('/');
  const outcomes = await page.evaluate(async () => {
    const modelPath = '/src/model.ts'; const { defaults } = await import(modelPath) as typeof import('../src/model');
    const policyPath = '/src/notificationPolicy.ts'; const policy = await import(policyPath) as typeof import('../src/notificationPolicy');
    const deliveryPath = '/src/notificationDelivery.ts'; const { deliverUsageNotices } = await import(deliveryPath) as typeof import('../src/notificationDelivery');
    const start = Date.now(); const originalNow = Date.now; const episodes = new Map<string, import('../src/notificationPolicy').PaceEpisode>();
    const settings = { ...defaults, notifications: { enabled: true, low: false, thresholds: false, pace: true, resetMinutes: 0 as const } };
    const outcomes: boolean[] = [];
    try {
      for (const [index, usedPercent] of [40, 46, 55, 55, 40, 60].entries()) {
        const now = start + index * 61_000; Date.now = () => now;
        const reading = { providerId: 'codex', connection: 'PRIVATE_PROFILE', label: 'Session', usedPercent, resetAt: start + 50 * 60_000, periodMinutes: 100, fetchedAt: now };
        outcomes.push(await deliverUsageNotices(policy.notificationCandidates(settings, [reading], now, episodes), () => true));
      }
    } finally { Date.now = originalNow; }
    return outcomes;
  });
  expect(outcomes).toEqual([false, true, true, false, false, true]);
  const notices = (await nativeCalls(page)).filter(call => call.command === 'queue_usage_notification').flatMap(call => call.args.notices as { kind: string }[]);
  expect(notices.map(notice => notice.kind)).toEqual(['pace_close', 'pace_risk', 'pace_risk']);
});

test('reset reminders preserve actual zero allowance usage and never fabricate a reset or send exhausted windows', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] } }); await page.goto('/');
  const kinds = await page.evaluate(async () => {
    const modelPath = '/src/model.ts'; const { defaults } = await import(modelPath) as typeof import('../src/model');
    const path = '/src/notificationPolicy.ts'; const { notificationCandidates } = await import(path) as typeof import('../src/notificationPolicy');
    const now = Date.now(); const settings = { ...defaults, notifications: { enabled: true, low: false, thresholds: false, pace: false, resetMinutes: 60 as const } };
    const base = { providerId: 'zed', connection: 'zed', label: 'Predictions', usedPercent: 0, resetAt: now + 60 * 60_000, fetchedAt: now };
    return [base, { ...base, resetAt: null }, { ...base, resetAt: now + 60 * 60_000 + 1 }, { ...base, usedPercent: 100 }].map(reading => notificationCandidates(settings, [reading], now, new Map()).map(notice => notice.kind));
  });
  expect(kinds).toEqual([['reset'], [], [], []]);
});

test('missing provider consent blocks notifications even if a saved preference says enabled', async ({ page }) => {
  await nativeBridge(page, { settings: { ...settings, legalVersion: '', notifications: preferences }, notificationPermission: 'authorized', quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 95, resetIn: 3_600_000 }] } } });
  await page.goto('/'); await expect(page.getByRole('dialog', { name: 'Before you connect' })).toBeVisible();
  expect(await countCalls(page, 'queue_usage_notification')).toBe(0); expect(await countCalls(page, 'request_notification_permission')).toBe(0);
});

test('saved coarse pace state detects worsening after restart and never stores raw profile or quota labels', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] } }); await page.goto('/');
  const outcomes = await page.evaluate(async () => {
    const modelPath = '/src/model.ts'; const { defaults } = await import(modelPath) as typeof import('../src/model');
    const policyPath = '/src/notificationPolicy.ts'; const policy = await import(policyPath) as typeof import('../src/notificationPolicy');
    const deliveryPath = '/src/notificationDelivery.ts'; const { deliverUsageNotices } = await import(deliveryPath) as typeof import('../src/notificationDelivery');
    const pacePath = '/src/notificationPace.ts'; const pace = await import(pacePath) as typeof import('../src/notificationPace');
    const settings = { ...defaults, notifications: { enabled: true, low: false, thresholds: false, pace: true, resetMinutes: 0 as const } };
    const start = Date.now(); const originalNow = Date.now; const outcomes: boolean[] = [];
    try {
      for (const [index, usedPercent] of [40, 46, 46, 60].entries()) {
        const now = start + index * 61_000; Date.now = () => now;
        const reading = { providerId: 'codex', connection: 'PRIVATE_PROFILE', label: 'PRIVATE_QUOTA', usedPercent, resetAt: start + 50 * 60_000, periodMinutes: 100, fetchedAt: now };
        const episodes = new Map<string, import('../src/notificationPolicy').PaceEpisode>();
        await pace.restoreNotificationPace([reading], episodes);
        const candidates = policy.notificationCandidates(settings, [reading], now, episodes);
        await pace.saveNotificationPace([reading], episodes);
        outcomes.push(await deliverUsageNotices(candidates, () => true));
      }
    } finally { Date.now = originalNow; }
    const saved = localStorage.getItem(pace.NOTIFICATION_PACE)!;
    return { outcomes, saved, count: JSON.parse(saved).length };
  });
  expect(outcomes.outcomes).toEqual([false, true, false, true]);
  expect(outcomes.saved).not.toMatch(/PRIVATE_|codex/); expect(outcomes.count).toBe(1);
});

test('delivery groups at most three quotas per minute and checks cancellation before reserving another request', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], liveProviders: [] } }); await page.goto('/');
  const outcomes = await page.evaluate(async preferences => {
    const modelPath = '/src/model.ts'; const { defaults } = await import(modelPath) as typeof import('../src/model');
    const policyPath = '/src/notificationPolicy.ts'; const policy = await import(policyPath) as typeof import('../src/notificationPolicy');
    const deliveryPath = '/src/notificationDelivery.ts'; const { deliverUsageNotices } = await import(deliveryPath) as typeof import('../src/notificationDelivery');
    const start = Date.now(); const originalNow = Date.now;
    const settings = { ...defaults, notifications: preferences };
    const readings = Array.from({ length: 4 }, (_, index) => ({ providerId: 'codex', connection: `profile_${index}`, label: 'Weekly', usedPercent: 95, resetAt: start + 3_600_000, fetchedAt: start }));
    const candidates = policy.notificationCandidates(settings, readings, start, new Map());
    try {
      const first = await deliverUsageNotices(candidates, () => true);
      const throttled = await deliverUsageNotices(candidates, () => true);
      Date.now = () => start + 61_000;
      const cancelled = await deliverUsageNotices(candidates, () => false);
      const resumed = await deliverUsageNotices(candidates, () => true);
      return [first, throttled, cancelled, resumed];
    } finally { Date.now = originalNow; }
  }, preferences);
  expect(outcomes).toEqual([true, false, false, true]);
  expect((await nativeCalls(page)).filter(call => call.command === 'queue_usage_notification').map(call => (call.args.notices as unknown[]).length)).toEqual([3, 1]);
});

test('a storage failure stops notification dispatch before an unrecorded attempt can reach macOS', async ({ page }) => {
  await nativeBridge(page, { settings: { ...settings, notifications: preferences }, notificationPermission: 'authorized', quotas: { codex: { metrics: [{ label: 'Weekly', usedPercent: 95, resetIn: 3_600_000 }] } } });
  await page.addInitScript(key => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, contents) { if (name === key) throw new DOMException('Synthetic storage full', 'QuotaExceededError'); original.call(this, name, contents); };
  }, HISTORY);
  await page.goto('/'); await navigate(page, 'Settings');
  await expect(page.getByText(/Notification history could not be read or saved/)).toBeVisible();
  expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
});

test('a paused, disconnected or token-suppressed connection cannot notify from its previous visible snapshot', async ({ page }) => {
  await page.goto('/');
  const results = await page.evaluate(async () => {
    const modelPath = '/src/model.ts'; const { defaults } = await import(modelPath) as typeof import('../src/model');
    const path = '/src/notificationPolicy.ts'; const { notificationReadings } = await import(path) as typeof import('../src/notificationPolicy');
    const now = Date.now(); const metrics = [{ label: 'Weekly', usedPercent: 95, resetAt: now + 60_000 }];
    const provider: import('../src/model').Provider = { id: 'codex', name: 'Codex', plan: '', color: '', initials: '', spendToday: null, fetchedAt: now, connectionKey: 'profile', metrics };
    const profile = { key: 'profile', providerId: 'codex' as const, label: 'Private label', directory: '/private/path' };
    const snapshot = { id: 'zed', name: 'Zed', plan: null, amounts: [], metrics, fetchedAt: now, cached: false, notice: null };
    return [
      notificationReadings({ ...defaults, profiles: [profile] }, [provider], [], now).length,
      notificationReadings({ ...defaults, profiles: [{ ...profile, paused: true }] }, [provider], [], now).length,
      notificationReadings({ ...defaults, profiles: [profile], tokenProviders: ['codex'], liveProviders: ['codex'] }, [provider], [], now).length,
      notificationReadings({ ...defaults, liveProviders: [] }, [{ ...provider, connectionKey: 'codex' }], [], now).length,
      notificationReadings({ ...defaults, additionalConnections: [{ id: 'zed', label: 'Zed', consentVersion: 1, enabled: false }] }, [], [{ id: 'zed', label: 'Zed', snapshot }], now).length,
      notificationReadings({ ...defaults, additionalConnections: [{ id: 'zed', label: 'Zed', consentVersion: 1, enabled: true }] }, [], [{ id: 'zed', label: 'Zed', snapshot }], now).length,
    ];
  });
  expect(results).toEqual([1, 0, 0, 0, 0, 1]);
});

test('an unsuccessful notification toggle stays checked and its recovery message follows the interface language', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, enabled: [], notifications: { ...preferences, enabled: true } }, notificationPermission: 'authorized' });
  await page.goto('/');
  await navigate(page, 'Settings');
  const toggle = page.getByRole('checkbox', { name: 'Send usage notifications', exact: true });
  await expect(toggle).toBeEnabled();
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(name, value) {
      if (name === key) { Storage.prototype.setItem = write; throw new Error('Fixture storage failure'); }
      write.call(this, name, value);
    };
  }, SETTINGS_KEY);
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page.getByText('Notification preferences could not be saved. Try again.')).toBeVisible();
  await page.locator('.quick-language').getByRole('combobox').click();
  await page.getByRole('option', { name: 'Français', exact: true }).click();
  const { fr } = await import('../src/i18n/fr');
  await expect(page.getByText(fr.settings.notifications.notSaved)).toBeVisible();
  await page.getByRole('checkbox', { name: fr.settings.notifications.toggle }).click();
  await expect(page.getByRole('checkbox', { name: fr.settings.notifications.toggle })).not.toBeChecked();
});

test('weekly remaining rule uses the actual allowance, persists, and stays quiet on a low session', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await page.clock.setFixedTime(now);
  await nativeBridge(page, { settings: { ...settings, theme: 'dark', notifications: { ...preferences, low: false } }, notificationPermission: 'authorized',
    quotas: { codex: { metrics: [{ label: 'Session', usedPercent: 95, resetIn: 3600000 }, { label: 'Weekly', usedPercent: 83, resetIn: 183600000 }] } } });
  await page.goto('/'); await navigate(page, 'Settings');
  const form = page.locator('.alert-settings');
  await expect(form.getByRole('combobox', { name: 'Quota window' })).toHaveText('Weekly');
  await expect(form.getByLabel('Alert at % left')).toHaveValue('20');
  await form.getByRole('button', { name: 'Add alert' }).click();
  await expect(form.getByRole('button', { name: 'Alert saved' })).toBeDisabled();
  await expect(form.getByRole('checkbox', { name: 'Codex · Weekly · 20% left' })).toBeChecked();
  await expect.poll(() => countCalls(page, 'queue_usage_notification')).toBe(1);
  const batch = (await nativeCalls(page)).find(call => call.command === 'queue_usage_notification')!.args;
  expect(batch.notices).toEqual([expect.objectContaining({ kind: 'remaining', providerId: 'codex', metricLabel: 'Weekly', remaining: 17, resetMinutes: 3060 })]);
  await form.screenshot({ path: testInfo.outputPath('weekly.png') });
  expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.reload();
  const alerts = page.getByRole('region', { name: 'Usage alerts' });
  await expect(alerts).toContainText('Codex · Weekly · 17% left · Resets in 2d 3h');
  await expect(alerts).not.toContainText('Session');
  expect(await countCalls(page, 'queue_usage_notification')).toBe(0);
  await navigate(page, 'Settings');
  await form.getByRole('checkbox', { name: 'Codex · Weekly · 20% left' }).uncheck();
  await expect(alerts).toBeHidden();
});

test('remaining rules include equality, skip higher allowances and rearm after a reset', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const modulePath = '/src/notificationPolicy.ts';
    const { notificationCandidates } = await import(modulePath) as typeof import('../src/notificationPolicy');
    const modelPath = '/src/model.ts';
    const { settingsFromValue } = await import(modelPath) as typeof import('../src/model');
    const rule = { key: 'weekly', providerId: 'codex', metric: 'Weekly', threshold: 80, remaining: true, enabled: true };
    const config = settingsFromValue({ alerts: [rule, { ...rule, key: 'invalid', metric: 0 }], notifications: { enabled: true, low: false } });
    const baseline = { providerId: 'codex', connection: 'codex', label: 'Weekly', usedPercent: 80, resetAt: Date.now() + 3600000, fetchedAt: Date.now() };
    return [baseline, { ...baseline, usedPercent: 79.99 }, { ...baseline, label: 'Session' }, { ...baseline, resetAt: baseline.resetAt + 604800000 }, { ...baseline, resetAt: null, usedPercent: 100 }].map(reading =>
      notificationCandidates(config, [reading], Date.now(), new Map()));
  });
  expect(result.map(row => row.length)).toEqual([1, 0, 0, 1, 1]);
  expect(result[0][0].remaining).toBe(20);
  expect(result[0][0].key).not.toEqual(result[3][0].key);
  expect(result[4][0].remaining).toBe(0);
  expect(result[4][0].resetMinutes).toBeUndefined();
});
