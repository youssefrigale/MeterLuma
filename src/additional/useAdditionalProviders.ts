import { isTauri } from '@tauri-apps/api/core';
import type { Settings } from '../model';
import { hasProviderConsent } from '../legal';
import { nativeLookup } from '../nativeLookup';
import { useUsageSchedule, type UsageJob } from '../useUsageSchedule';
import { additionalConnections, additionalProvider, type AdditionalResult, type AdditionalSnapshot } from './model';

export function snapshotFromNative(raw: unknown, id: string): AdditionalSnapshot {
  const snapshot = raw as AdditionalSnapshot | null;
  if (!snapshot || snapshot.id !== id || typeof snapshot.name !== 'string' || snapshot.name.length > 120 || !Number.isFinite(snapshot.fetchedAt) || snapshot.fetchedAt < 0 || typeof snapshot.cached !== 'boolean' || !(snapshot.plan === null || typeof snapshot.plan === 'string') || !(snapshot.notice === null || typeof snapshot.notice === 'string') || !Array.isArray(snapshot.metrics) || !Array.isArray(snapshot.amounts)
      || snapshot.metrics.length > 32 || snapshot.amounts.length > 64 || snapshot.metrics.length + snapshot.amounts.length === 0 || !(snapshot.warning === undefined || typeof snapshot.warning === 'boolean')
      || (snapshot.plan?.length ?? 0) > 120 || (snapshot.notice?.length ?? 0) > 1000
      || !snapshot.metrics.every(metric => !!metric && typeof metric.label === 'string' && metric.label.length <= 100 && Number.isFinite(metric.usedPercent) && metric.usedPercent >= 0 && (metric.resetAt === null || Number.isFinite(metric.resetAt)))
      || !snapshot.amounts.every(amount => !!amount && typeof amount.label === 'string' && amount.label.length <= 100 && Number.isFinite(amount.value) && typeof amount.unit === 'string' && amount.unit.length <= 32 && (amount.currency === null || /^[A-Z]{3}$/.test(amount.currency)))) {
    throw new Error('The provider returned an unsupported usage snapshot.');
  }
  return snapshot;
}
function failure(reason: unknown) {
  const failure = reason as { message?: unknown; retryAt?: unknown; lastSnapshot?: unknown } | null;
  return { message: typeof failure?.message === 'string' ? failure.message : typeof reason === 'string' ? reason : 'Usage could not be read. Try refreshing.', retryAt: typeof failure?.retryAt === 'number' && Number.isFinite(failure.retryAt) ? failure.retryAt : undefined, snapshot: failure?.lastSnapshot };
}

export function useAdditionalProviders(settings: Settings) {
  const connections = isTauri() && !settings.demo && hasProviderConsent(settings)
    ? additionalConnections(settings.additionalConnections).filter(connection => connection.enabled !== false && !settings.pendingCredentialWrites?.some(row => row.id === `external-${connection.id}`) && additionalProvider(connection.id)?.state === 'ready')
    : [];
  const interval = Math.max(5, settings.refreshMinutes) * 60_000;
  const jobs: UsageJob<AdditionalSnapshot>[] = connections.map(({ id }) => ({
    key: id, connection: id, interval: () => interval,
    async read(fresh) {
      try {
        const raw = await nativeLookup<unknown>('refresh_additional_provider', { providerId: id, forceRefresh: fresh });
        const snapshot = snapshotFromNative(raw, id);
        return { value: snapshot, succeededAt: snapshot.fetchedAt };
      } catch (reason) {
        const rejected = failure(reason);
        let snapshot: AdditionalSnapshot | undefined;
        if (rejected.snapshot) {
          try { snapshot = { ...snapshotFromNative(rejected.snapshot, id), cached: true }; }
          catch { /* An invalid cached reading must not mask the provider error. */ }
        }
        return { value: snapshot, error: rejected.message, retryAt: rejected.retryAt, succeededAt: snapshot?.fetchedAt };
      }
    },
  }));
  const schedule = useUsageSchedule(jobs, interval);
  const results: AdditionalResult[] = connections.map(({ id, label }, index) => {
    const row = schedule.get(jobs[index]);
    return { id, label, snapshot: row?.value, loading: !row || row.loading, error: row?.error, retryAt: row?.retryAt,
      attemptedAt: row?.attemptedAt, lastSuccessAt: row?.lastSuccessAt, nextRefreshAt: row?.nextRefreshAt };
  });
  return { results, nextRefreshAt: schedule.nextRefreshAt, loading: results.some(result => result.loading), recheck: schedule.recheck, refresh: schedule.refresh, tokenChanged: schedule.invalidate };
}
