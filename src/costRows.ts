import { connectionLabel } from './providerConnections';
import type { LiveResult } from './useLiveProviders';
import { costRangeCoverage, type CostRange } from './coverage';
import { providerNames, short } from './format';
import { m } from './i18n';

export function costRow(connection: LiveResult, range: CostRange) {
  const history = connection.provider?.history;
  const recorded = history?.available ? costRangeCoverage(history, range) : undefined;
  const cost = recorded?.cost ?? null;
  const tokens = recorded && recorded.recorded.length > 0 ? m.panel.costs.recordedTokens(short(recorded.total)) : undefined;
  return {
    id: connection.id, key: connection.key,
    name: `${providerNames[connection.id]}${connection.label ? ` · ${connectionLabel(connection.label)}` : ''}`,
    cost, rateTableDate: history?.rateTableDate, unpriced: recorded?.unpriced ?? 0, unpricedModels: recorded?.unpricedModels ?? [], label: recorded?.recorded.length ? recorded.label : '', shorter: recorded?.shorter === true,
    status: cost !== null ? m.panel.costs.priced : tokens ? m.panel.costs.notPriced : connection.historyLoading ? m.common.reading : m.common.unavailable,
    note: cost !== null ? undefined : tokens ?? (connection.historyLoading ? m.panel.costs.readingUsage : connection.error?.includes('history could not be read') ? m.panel.costs.historyUnreadable : m.panel.costs.noHistory),
  };
}
