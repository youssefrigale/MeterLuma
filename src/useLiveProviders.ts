import { isTauri } from '@tauri-apps/api/core';
import type { Provider, ProviderId, Settings, UsageHistory } from './model';
import { hasClaudeUsageConsent, hasProviderConsent } from './legal';
import { quotaFailure, type QuotaFailure } from './providerState';
import { neutralColors, providerNames } from './format';
import { nativeLookup } from './nativeLookup';
import { useUsageSchedule, type ConnectionHealth, type UsageJob } from './useUsageSchedule';
import { providerConnections } from './providerConnections';

export interface LiveResult extends ConnectionHealth { id: ProviderId; key: string; label?: string; provider?: Provider; error?: string; quotaFailure?: QuotaFailure; loading?: boolean; quotaLoading?: boolean; historyLoading?: boolean }

export const hasQuotas = (id: ProviderId, settings: Settings) => id !== 'claude' || hasClaudeUsageConsent(settings);
export const hasHistory = (id: ProviderId) => id !== 'cursor';

interface QuotaReading { provider?: Provider; failure?: QuotaFailure }
export function useLiveProviders(settings: Settings) {
  const accounts = !settings.demo && isTauri() && hasProviderConsent(settings) ? providerConnections(settings) : [];
  const interval = Math.max(5, settings.refreshMinutes) * 60_000;
  const quotaJobs = new Map<string, UsageJob<QuotaReading>>();
  const historyJobs = new Map<string, UsageJob<UsageHistory>>();
  for (const { id, key, directory, tokenMode } of accounts) {
    if (hasQuotas(id, settings)) quotaJobs.set(key, {
      key: JSON.stringify([id, key, directory]), connection: key,
      interval: value => id === 'claude' && value?.failure?.code !== 'rate_limited'
        ? value?.provider?.metrics.some(metric => metric.label === 'Session' && metric.usedPercent >= 75 && metric.usedPercent < 100) ? 30_000 : 60_000
        : interval,
      async read(fresh) {
        try {
          const provider = await nativeLookup<Provider>('refresh_provider', { providerId: id, configDirectory: directory, forceRefresh: fresh, ...(id === 'claude' ? { claudeLive: true } : {}), ...(tokenMode ? { tokenMode: true } : {}) });
          return { value: { provider }, succeededAt: provider.fetchedAt };
        } catch (reason) {
          const failure = quotaFailure(reason);
          const provider = failure.lastSnapshot && { ...failure.lastSnapshot, cached: true };
          return { value: { failure, provider }, error: failure.message, retryAt: failure.retryAt, succeededAt: provider?.fetchedAt };
        }
      },
    });
    if (!tokenMode && hasHistory(id)) historyJobs.set(key, {
      key: JSON.stringify([id, key, directory, settings.historyDays]), connection: key, interval: () => interval,
      async read() {
        try {
          const history = await nativeLookup<UsageHistory>('read_usage_history', { providerId: id, configDirectory: directory, days: settings.historyDays });
          return { value: history, succeededAt: history.scannedAt };
        } catch { return { error: 'Recorded local history could not be read.' }; }
      },
    });
  }
  const quotas = useUsageSchedule([...quotaJobs.values()], interval);
  const histories = useUsageSchedule([...historyJobs.values()], interval);
  const results: LiveResult[] = accounts.map(({ id, key, label, tokenMode }) => {
    const quotaJob = quotaJobs.get(key);
    const historyJob = historyJobs.get(key);
    const quota = quotaJob && quotas.get(quotaJob);
    const activity = historyJob && histories.get(historyJob);
    const failure = quota?.value?.failure;
    const history = activity?.value;
    const historyLoading = !!historyJob && (!activity || activity.loading);
    const quotaLoading = !!quotaJob && (!quota || quota.loading);
    const data = quota?.value?.provider ?? (history && (!quotaJob || history.available) ? { id, initials: '', plan: 'Local history', metrics: [], spendToday: null, historyOnly: !quotaJob } : undefined);
    const provider = data && { ...data, id, name: providerNames[id], color: neutralColors[id], history, historyLoading, tokenOnly: tokenMode, connectionKey: key, accountLabel: label,
      quotaState: quotaJob ? failure?.code ?? (quota?.error ? 'unavailable' : 'live') : undefined, quotaLoading: quotaLoading && !quota?.value && !quota?.error, retryAt: failure?.retryAt } satisfies Provider;
    const primary = quotaJob ? quota : activity;
    const error = [quota?.error, activity?.error].filter(Boolean).join(' ') || undefined;
    return { id, key, label, provider, error, quotaFailure: failure, historyLoading, quotaLoading, loading: quotaLoading || historyLoading,
      attemptedAt: primary?.attemptedAt, lastSuccessAt: primary?.lastSuccessAt, nextRefreshAt: primary?.nextRefreshAt };
  });
  const quotaTimes = results.flatMap(row => row.lastSuccessAt ?? []);
  const updatedAt = Math.max(...(quotaTimes.length ? quotaTimes : results.flatMap(row => row.provider?.history?.scannedAt ?? [])));
  const next = Math.min(quotas.nextRefreshAt ?? Infinity, histories.nextRefreshAt ?? Infinity);
  return { results, updatedAt: Number.isFinite(updatedAt) ? updatedAt : null, nextRefreshAt: Number.isFinite(next) ? next : null, loading: results.some(row => row.loading),
    recheck() { quotas.recheck(); histories.recheck(); },
    refresh(key?: string) { quotas.refresh(key); histories.refresh(key); },
    tokenChanged(id: ProviderId) { for (const account of accounts) if (account.id === id) { quotas.invalidate(account.key); histories.invalidate(account.key); } },
  };
}
