import { additionalConnections, additionalProvider, supportsAdditionalQuota, visibleAdditionalReadings, type AdditionalResult } from './additional/model';
import { LOW_ALLOWANCE_REMAINING, providerNames, visibleMetrics, wholeRemainingPercent, quotaPercent, remainingPercent } from './format';
import type { Provider, Settings } from './model';
import { selectTrayMetric } from './pacing';
import { connectionLabel, providerConnections } from './providerConnections';
import { m, nativeText } from './i18n';
import { hasClaudeUsageConsent } from './legal';

export interface TrayPin { provider: string; connection: string; metric?: string }
export function readTrayPin(value: unknown): TrayPin | undefined {
  if (!value || typeof value !== 'object') return;
  const { provider, connection, metric } = value as Record<string, unknown>;
  if (typeof provider !== 'string' || !(['codex', 'claude', 'cursor'].includes(provider) || supportsAdditionalQuota(provider))) return;
  if (typeof connection !== 'string' || !/^[a-zA-Z0-9_:-]{1,100}$/.test(connection)) return;
  if (metric !== undefined && (typeof metric !== 'string' || !metric.trim() || metric.length > 64 || /[\u0000-\u001f\u007f]/.test(metric))) return;
  return { provider, connection, ...(metric ? { metric } : {}) };
}

export function quotaConnections(settings: Settings) {
  return [
    ...providerConnections(settings).filter(row => row.id !== 'claude' || hasClaudeUsageConsent(settings)).map(row => ({
      provider: row.id, view: row.id, connection: row.key, name: [providerNames[row.id], connectionLabel(row.label)].filter(Boolean).join(' · '),
    })),
    ...additionalConnections(settings.additionalConnections).filter(row => row.enabled && supportsAdditionalQuota(row.id)).map(row => {
      const name = additionalProvider(row.id)!.name;
      const view = `additional:${row.id}` as const;
      return { provider: row.id, view, connection: view, name: row.label === name ? name : name + ' · ' + row.label };
    }),
  ];
}

export function pinnedTrayReading(pin: TrayPin, providers: Provider[], additional: AdditionalResult[], settings: Settings, now: number) {
  const entry = quotaConnections(settings).find(row => row.connection === pin.connection && row.provider === pin.provider);
  const core = entry && providers.find(p => p.id === pin.provider && (p.connectionKey ?? p.id) === pin.connection && !p.historyOnly);
  const extra = entry && pin.connection === 'additional:' + pin.provider ? additional.find(row => row.id === pin.provider)?.snapshot : undefined;
  const metrics = core ? visibleMetrics(core, now) : extra ? visibleAdditionalReadings(extra, now).metrics : [];
  const available = metrics.filter(m => m.resetAt === null || m.resetAt > now);
  const metric = pin.metric ? available.find(item => item.label === pin.metric) : selectTrayMetric(available, settings.trayMetric);
  const cached = !!(core?.cached || extra?.cached);
  const name = entry?.name ?? additionalProvider(pin.provider)?.name ?? providerNames[pin.provider as keyof typeof providerNames];
  const status = { provider: pin.provider, ...(metric ? { remaining: wholeRemainingPercent(metric.usedPercent) } : { value: '—' }), cached, demo: false, warning: !!metric && 100 - metric.usedPercent <= LOW_ALLOWANCE_REMAINING };
  const description = metric ? m.panel.tray.limit(name, nativeText(metric.label), quotaPercent(remainingPercent(metric.usedPercent))) : [name, nativeText(pin.metric), m.panel.tray.usageUnavailable].filter(Boolean).join(' · ');
  return { status, metrics: available, description: description + (cached ? m.common.cachedSuffix : '') };
}
