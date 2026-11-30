import { AppSelect } from './AppSelect';
import { additionalProvider, supportsLiveAdditionalQuota, type AdditionalResult } from './additional/model';
import { hasClaudeUsageConsent } from './legal';
import { quotaConnections } from './trayPin';
import { connectionLabel } from './providerConnections';
import { useEffect, useState } from 'react';
import type { AlertRule, Provider, ProviderId, Settings } from './model';
import { providerNames } from './format';
import { m, nativeText } from './i18n';
import { activeLocale } from './i18n/runtime';

export const DISMISSALS_KEY = 'meterluma.alert-dismissals.v1';
// A quota stays fresh until shortly after the next scheduled refresh, and never less than 10 minutes.
export const alertFreshness = (refreshMinutes: number) => Math.max(10, Math.max(5, refreshMinutes) + 2) * 60_000;

export function activeAlerts(rules: AlertRule[], providers: Provider[], now: number, demo: boolean, refreshMinutes = 5, additional: AdditionalResult[] = []) {
  if (demo) return [];
  const readings = [...providers, ...additional.flatMap(result => {
    const snapshot = result.snapshot;
    if (!snapshot || !supportsLiveAdditionalQuota(result.id) || result.error || snapshot.warning) return [];
    return [{ ...snapshot, connectionKey: 'additional:' + result.id, accountLabel: result.label === snapshot.name ? undefined : result.label, historyOnly: false, quotaState: 'live' as const }];
  })];
  return rules.filter(rule => rule.enabled).flatMap(rule => readings.filter(provider => provider.id === rule.providerId && (!rule.connection || rule.connection === (provider.connectionKey ?? provider.id)) && !provider.cached && !provider.historyOnly && (!provider.quotaState || provider.quotaState === 'live') && typeof provider.fetchedAt === 'number' && now >= provider.fetchedAt && now - provider.fetchedAt <= alertFreshness(refreshMinutes)).flatMap(provider =>
    provider.metrics.filter(metric => Number.isFinite(metric.usedPercent) && metric.usedPercent >= rule.threshold && (metric.resetAt === null || metric.resetAt > now)).map(metric => ({
      // Reset times are rounded to the minute so small timestamp jitter does not resurrect a dismissed alert.
      key: `${rule.key}:${provider.connectionKey ?? provider.id}:${metric.label}:${metric.resetAt === null ? 'unknown' : Math.round(metric.resetAt / 60_000)}`,
      message: m.settings.alerts.message(`${provider.name}${provider.accountLabel ? ` · ${connectionLabel(provider.accountLabel)}` : ''}`, nativeText(metric.label), metric.usedPercent.toLocaleString(activeLocale(), { maximumFractionDigits: 1 }), rule.threshold),
    })),
  ));
}

function readDismissed(): string[] {
  try { const value: unknown = JSON.parse(localStorage.getItem(DISMISSALS_KEY) ?? '[]'); return Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string').slice(-100) : []; }
  catch { return []; }
}

export function UsageAlerts({ settings, providers, additional, now }: { settings: Settings; providers: Provider[]; additional: AdditionalResult[]; now: number }) {
  // Saved in localStorage so a dismissal survives restarts.
  const [dismissed, setDismissed] = useState(readDismissed);
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === DISMISSALS_KEY || event.key === null) setDismissed(readDismissed()); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function dismiss(key: string) {
    const next = [...dismissed.filter(value => value !== key), key].slice(-100);
    setDismissed(next);
    try { localStorage.setItem(DISMISSALS_KEY, JSON.stringify(next)); } catch { /* The dismissal still applies until MeterLuma restarts. */ }
  }
  const alerts = activeAlerts(settings.alerts, providers, now, settings.demo, settings.refreshMinutes, additional).filter(alert => !dismissed.includes(alert.key));
  if (!alerts.length) return null;
  return <section className="usage-alerts" aria-label={m.settings.alerts.region}>{alerts.map(alert => <div className="notice" role="status" key={alert.key}><p>{alert.message}</p><button className="text-button" aria-label={m.settings.alerts.dismissLabel(alert.message)} onClick={() => dismiss(alert.key)}>{m.settings.alerts.dismiss}</button></div>)}</section>;
}

export function AlertSettings({ settings, update }: { settings: Settings; update: (value: Partial<Settings>) => void }) {
  const [selection, setSelection] = useState('codex');
  const choices = [
    ...(hasClaudeUsageConsent(settings) ? ['claude'] : []).concat(['codex', 'cursor']).map(id => ({ id, value: id, connection: undefined as string | undefined, name: providerNames[id as ProviderId] })),
    ...quotaConnections(settings).filter(row => additionalProvider(row.provider) ? supportsLiveAdditionalQuota(row.provider) : row.connection !== row.provider || settings.profiles.some(profile => profile.providerId === row.provider)).map(row => ({ id: row.provider, connection: row.connection, value: JSON.stringify([row.provider, row.connection]), name: row.name })),
  ];
  const selected = choices.find(choice => choice.value === selection) ?? choices[0];
  function ruleName(rule: AlertRule) {
    return choices.find(row => row.id === rule.providerId && row.connection === rule.connection)?.name ?? [additionalProvider(rule.providerId)?.name ?? providerNames[rule.providerId as ProviderId], settings.profiles.find(profile => profile.key === rule.connection)?.label].filter(Boolean).join(' · ');
  }
  const [threshold, setThreshold] = useState(80);
  const text = m.settings.alerts;
  return <section className="panel feature-panel"><h2>{text.heading}</h2><p>{text.description}</p>
    <form className="feature-form" onSubmit={event => { event.preventDefault(); if (settings.alerts.length >= 12) return; update({ alerts: [...settings.alerts, { key: crypto.randomUUID(), providerId: selected.id, connection: selected.connection, threshold, enabled: true }] }); }}>
      <label>{text.provider}<AppSelect aria-label={text.provider} value={selected.value} onValueChange={value => setSelection(value)}>{choices.map(row => <option key={row.value} value={row.value}>{row.name}</option>)}</AppSelect></label>
      <label>{text.threshold}<input type="number" min="1" max="100" required value={threshold} onChange={event => setThreshold(Number(event.target.value))}/></label><button className="button" disabled={settings.alerts.length >= 12}>{text.add}</button>
    </form>
    <ul className="feature-rows">{settings.alerts.map(rule => <li key={rule.key}><label><input type="checkbox" checked={rule.enabled} onChange={() => update({ alerts: settings.alerts.map(row => row.key === rule.key ? { ...row, enabled: !row.enabled } : row) })}/>{text.rule(ruleName(rule), rule.threshold)}</label><button className="text-button" aria-label={text.removeLabel(ruleName(rule), rule.threshold)} onClick={() => update({ alerts: settings.alerts.filter(row => row.key !== rule.key) })}>{text.remove}</button></li>)}</ul>
  </section>;
}
