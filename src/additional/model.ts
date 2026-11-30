import catalog from './catalog.json' with { type: 'json' };
import type { Metric } from '../model';
import type { ConnectionHealth } from '../useUsageSchedule';

export const additionalCatalog = catalog;
export const additionalProvider = (id: string) => additionalCatalog.find(provider => provider.id === id);
export const supportsAdditionalQuota = (id: string) => additionalProvider(id)?.readingKind === 'quota';
// The local IDE readers return previously saved quotas. Only fresh API and CLI
// allowances can produce a threshold alert or desktop notification.
export function supportsLiveAdditionalQuota(id: string) {
  const spec = additionalProvider(id);
  return spec?.readingKind === 'quota' && spec.source !== 'local';
}
export const additionalHasAllowance = (id: string) => {
  const kind = additionalProvider(id)?.readingKind;
  return kind === 'quota' || kind === 'amount';
};
export interface AdditionalConnection { id: string; label: string; consentVersion: 1; enabled?: boolean }
export interface AdditionalAmount { label: string; value: number; currency: string | null; unit: string }
export interface AdditionalSnapshot { id: string; name: string; plan: string | null; metrics: Metric[]; amounts: AdditionalAmount[]; fetchedAt: number; cached: boolean; notice: string | null; warning?: boolean }
export interface AdditionalResult extends ConnectionHealth { id: string; label: string; snapshot?: AdditionalSnapshot; loading?: boolean; error?: string; retryAt?: number }

export function additionalConnections(raw: unknown): AdditionalConnection[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((connection): connection is AdditionalConnection => !!connection && typeof connection === 'object' && typeof connection.id === 'string' && !!additionalProvider(connection.id) && connection.consentVersion === 1 && typeof connection.label === 'string' && connection.label.trim().length > 0 && connection.label.length <= 60 && !/[\x00-\x1f\x7f]/.test(connection.label))
    .filter((connection, index, connections) => connections.findIndex(other => other.id === connection.id) === index).slice(0, 64)
    .map(connection => ({ id: connection.id, label: connection.label.trim(), consentVersion: 1, enabled: connection.enabled !== false }));
}

// Mirror the native readers' age limits. An API error fallback is usable for five
// minutes; the two saved IDE readers use the source timestamp and their own limits.
export function additionalCacheDeadline(snapshot: AdditionalSnapshot) {
  const maxAge = snapshot.id === 'kiro' ? 900_000 : snapshot.id === 'jetbrains' ? 86_400_000 : 300_000;
  return snapshot.fetchedAt + maxAge + 1;
}

export function visibleAdditionalReadings(snapshot: AdditionalSnapshot, now: number) {
  if (!snapshot.cached) return snapshot;
  if (snapshot.fetchedAt > now || now >= additionalCacheDeadline(snapshot)) return { metrics: [], amounts: [] };
  return { metrics: snapshot.metrics.filter(metric => metric.resetAt === null || metric.resetAt > now), amounts: snapshot.amounts };
}
