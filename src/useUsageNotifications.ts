import { useEffect, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import type { Provider, Settings } from './model';
import type { AdditionalResult } from './additional/model';
import { hasProviderConsent } from './legal';
import { notificationPreferences, type NotificationPreferences } from './notificationPreferences';
import { notificationCandidates, notificationReadings, type NotificationReading, type PaceEpisode } from './notificationPolicy';
import { deliverUsageNotices, NOTIFICATION_HISTORY } from './notificationDelivery';
import { restoreNotificationPace, saveNotificationPace, NOTIFICATION_PACE } from './notificationPace';
import { m, nativeText } from './i18n';

export type NotificationPermission = 'not_determined' | 'denied' | 'authorized' | 'provisional' | 'unsupported' | 'unavailable';
const allowed = (permission: NotificationPermission | undefined) => permission === 'authorized' || permission === 'provisional';

export function useUsageNotifications(options: { readings: NotificationReading[]; settings: Settings; languageReady: boolean; providers: Provider[]; additional: AdditionalResult[]; remember: (preferences: NotificationPreferences) => boolean }) {
  const [permission, setPermission] = useState<NotificationPermission>();
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  // A preview failure must never pause the automatic delivery effect.
  const [testState, setTestState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  useEffect(() => {
    if (testState !== 'sent') return;
    const timer = window.setTimeout(() => setTestState('idle'), 4000);
    return () => window.clearTimeout(timer);
  }, [testState]);
  type Issue = 'notSaved' | 'readFailed' | 'notAllowed' | 'requestFailed' | 'storageFailed' | 'clearFailed' | 'openFailed' | { reason: string };
  const [issue, setIssue] = useState<Issue>();
  const error = typeof issue === 'string' ? m.settings.notifications[issue] : issue ? m.settings.notifications.paused(nativeText(issue.reason)) : '';
  const episodes = useRef(new Map<string, PaceEpisode>());
  const pending = useRef(false);
  const mounted = useRef(false);
  const inspected = useRef(false);
  const dispatchLatest = useRef<(() => void) | undefined>(undefined);
  const latest = useRef({ ...options, permission }); latest.current = { ...options, permission };
  const preferences = notificationPreferences(options.settings.notifications);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function remember(preferences: NotificationPreferences) {
    if (!latest.current.remember(preferences)) setIssue('notSaved');
  }
  async function sendTest() {
    if (!isTauri() || busy || sending || testState === 'sending' || testState === 'sent') return;
    if (!allowed(permission) && permission !== 'not_determined') return;
    setTestState('sending');
    try {
      if (permission === 'not_determined') {
        const actual = await invoke<NotificationPermission>('request_notification_permission');
        setPermission(actual);
        if (!allowed(actual)) { setTestState('idle'); return; }
      }
      await invoke('send_test_notification');
      setTestState('sent');
    } catch {
      // Permission may have changed outside the app since Settings opened.
      try { setPermission(await invoke<NotificationPermission>('notification_permission')); }
      catch { setPermission('unavailable'); }
      setTestState('failed');
    }
  }
  async function readPermission() {
    if (testState === 'failed') setTestState('idle');
    setBusy(true); setIssue(undefined);
    try { setPermission(await invoke<NotificationPermission>('notification_permission')); }
    catch { setPermission('unavailable'); setIssue('readFailed'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (inspected.current) return;
    inspected.current = true;
    if (isTauri()) void readPermission();
  }, []);
  async function toggle() {
    if (busy) return;
    const current = notificationPreferences(latest.current.settings.notifications);
    if (current.enabled) { setIssue(undefined); remember({ ...current, enabled: false }); return; }
    setBusy(true); setIssue(undefined);
    try {
      const actual = allowed(permission) ? permission : await invoke<NotificationPermission>('request_notification_permission');
      setPermission(actual);
      if (allowed(actual)) remember({ ...notificationPreferences(latest.current.settings.notifications), enabled: true });
      else setIssue('notAllowed');
    } catch { setIssue('requestFailed'); }
    finally { setBusy(false); }
  }
  function permitted() {
    const current = latest.current;
    return isTauri() && current.languageReady && notificationPreferences(current.settings.notifications).enabled && hasProviderConsent(current.settings) && !current.settings.demo && allowed(current.permission);
  }
  const now = Date.now();
  const readings = options.readings;
  const nextReminderAt = permitted() && !error && preferences.resetMinutes
    ? Math.min(...readings.flatMap(row => row.resetAt !== null && row.usedPercent < 100 ? [row.resetAt - preferences.resetMinutes * 60_000] : []).filter(time => time > now))
    : Infinity;
  const signature = JSON.stringify([readings, preferences, options.settings.alerts, options.languageReady, permission, error, options.settings.demo, hasProviderConsent(options.settings)]);
  useEffect(() => {
    if (!permitted() || error) return;
    let active = true;
    async function dispatch() {
      if (!active || pending.current || !permitted()) return;
      pending.current = true; setSending(true);
      const current = latest.current; const now = Date.now();
      try {
        const readings = notificationReadings(current.settings, current.providers, current.additional, now);
        if (notificationPreferences(current.settings.notifications).pace) await restoreNotificationPace(readings, episodes.current);
        if (!active || !permitted()) return;
        const candidates = notificationCandidates(current.settings, readings, now, episodes.current);
        if (notificationPreferences(current.settings.notifications).pace) await saveNotificationPace(readings, episodes.current);
        await deliverUsageNotices(candidates, () => active && permitted());
      }
      catch (reason) { if (mounted.current && notificationPreferences(latest.current.settings.notifications).enabled) setIssue(typeof reason === 'string' ? { reason } : 'storageFailed'); }
      finally { pending.current = false; if (mounted.current) setSending(false); if (!active) dispatchLatest.current?.(); }
    }
    dispatchLatest.current = () => { void dispatch(); };
    void dispatch(); const timer = window.setInterval(() => void dispatch(), 30_000);
    return () => { active = false; dispatchLatest.current = undefined; window.clearInterval(timer); };
  }, [signature]);
  function clearHistory() {
    if (pending.current) return;
    try { localStorage.removeItem(NOTIFICATION_HISTORY); localStorage.removeItem(NOTIFICATION_PACE); episodes.current.clear(); setIssue(undefined); void readPermission(); }
    catch { setIssue('clearFailed'); }
  }
  async function openSettings() {
    try { await invoke('open_notification_settings'); }
    catch { setIssue('openFailed'); }
  }
  return { preferences, permission, nextReminderAt, recheck: () => dispatchLatest.current?.(), busy: busy || sending || testState === 'sending', testState, sendTest, error, toggle, readPermission, clearHistory, openSettings, change: (update: Partial<NotificationPreferences>) => remember({ ...notificationPreferences(latest.current.settings.notifications), ...update }) };
}
