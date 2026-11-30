import { keychainLocked } from './KeychainAccess';
import type { Provider } from './model';
import type { LiveResult } from './useLiveProviders';
import { visibleAdditionalReadings, type AdditionalResult } from './additional/model';
import { providerNames, visibleMetrics } from './format';
import { m, nativeText } from './i18n';

export function trayWarningReasons(core: LiveResult[], additional: AdditionalResult[], selected: Provider | undefined, timing: { now: number; interval: number }) {
  const { now, interval } = timing;
  const w = m.provider.warnings;
  const reasons = core.flatMap(result => [
    ...(result.error ? [w.named(providerNames[result.id], keychainLocked(result.error) ? m.connections.keychain.unlockSaved : result.quotaFailure ? w.usageFailed : w.historyFailed)] : []),
    ...(result.provider ? visibleMetrics(result.provider, now).filter(metric => metric.usedPercent >= 100).map(metric => w.named(providerNames[result.id], w.exhausted(nativeText(metric.label)))) : []),
  ]);
  for (const result of additional) {
    const name = result.snapshot?.name ?? result.label;
    if (result.error) reasons.push(w.named(name, keychainLocked(result.error) ? m.connections.keychain.unlockSaved : w.usageFailed));
    if (result.snapshot) {
      reasons.push(...snapshotWarnings(result.snapshot, now, interval).map(reason => w.named(name, reason)));
      if (result.snapshot.warning) reasons.push(w.named(name, w.providerWarning));
      // A cached window that has already reset is no longer exhausted, matching core providers.
      reasons.push(...visibleAdditionalReadings(result.snapshot, now).metrics.filter(metric => metric.usedPercent >= 100).map(metric => w.named(name, w.exhausted(nativeText(metric.label)))));
    }
  }
  if (selected) reasons.push(...snapshotWarnings(selected, now, interval).map(reason => w.named(selected.name, reason)));
  return [...new Set(reasons)];
}

function snapshotWarnings(snapshot: Pick<Provider, 'cached' | 'fetchedAt' | 'metrics'>, now: number, interval: number) {
  const w = m.provider.warnings;
  return [
    ...(snapshot.cached ? [w.cached] : []),
    ...(snapshot.fetchedAt !== undefined && now < snapshot.fetchedAt ? [w.future] : []),
    ...(snapshot.fetchedAt !== undefined && now - snapshot.fetchedAt > interval * 2 ? [w.outOfDate] : []),
    ...snapshot.metrics.filter(metric => metric.resetAt !== null && metric.resetAt <= now).map(metric => w.resetDue(nativeText(metric.label))),
  ];
}
