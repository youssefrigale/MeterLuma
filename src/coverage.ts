// Recorded-history coverage. Days before coverageStart have no local logs; they are not zero-usage days.
import type { UsageDay, UsageHistory } from './model';
import { formatDay } from './format';
import { m } from './i18n';

export interface Coverage {
  start: string | null; shorter: boolean; recorded: UsageDay[]; isRecorded: (date: string) => boolean;
  total: number; unpriced: number; unpricedModels: [string, number][]; cost?: number; priced: boolean; label: string;
}

export function dayCost(day: UsageDay) {
  // Older native builds returned a zero-dollar subtotal even when every token lacked a price.
  return day.totalTokens > 0 && day.totalTokens === day.unpricedTokens ? undefined : day.estimatedCostUsd ?? undefined;
}
const hasPricedTokens = (day: UsageDay) => day.totalTokens > 0 && dayCost(day) !== undefined;

export function coverage(history: UsageHistory, days: UsageDay[] = history.days): Coverage {
  // Older native builds did not report coverage; treat their whole window as recorded.
  const start = history.coverageStart === undefined ? history.days[0]?.date ?? null : history.coverageStart;
  const isRecorded = (date: string) => start !== null && date >= start;
  const recorded = days.filter(day => isRecorded(day.date));
  const shorter = start !== null && !!days[0] && start > days[0].date;
  const total = recorded.reduce((sum, day) => sum + day.totalTokens, 0);
  const unpriced = recorded.reduce((sum, day) => sum + (day.unpricedTokens ?? 0), 0);
  const models = new Map<string, number>();
  for (const day of recorded) {
    for (const [name, tokens] of Object.entries(day.unpricedModels ?? {})) models.set(name, (models.get(name) ?? 0) + tokens);
  }
  const unpricedModels = [...models].sort(([a, left], [b, right]) => right - left || a.localeCompare(b));
  const priced = recorded.some(hasPricedTokens);
  const quiet = recorded.length > 0 && total === 0 && recorded.every(day => day.estimatedCostUsd === 0) && history.days.some(hasPricedTokens);
  const complete = recorded.every(day => typeof day.estimatedCostUsd === 'number' || day.totalTokens === day.unpricedTokens);
  const cost = complete && (priced || quiet) ? recorded.reduce((sum, day) => sum + (dayCost(day) ?? 0), 0) : undefined;
  const label = start !== null && shorter ? m.common.since(formatDay(start)) : m.common.lastDays(days.length);
  return { start, shorter, recorded, isRecorded, total, unpriced, unpricedModels, cost, priced, label };
}

export type CostRange = 'Today' | 'Yesterday' | '30 Days';
export function costRangeCoverage(history: UsageHistory, range: CostRange) {
  return coverage(history, range === 'Today' ? history.days.filter(day => day.date === history.today) : range === 'Yesterday' ? history.days.slice(-2, -1) : history.days.slice(-30));
}

export function dayValue(history: UsageHistory, day: UsageDay | undefined) {
  if (!day) return undefined;
  const start = history.coverageStart === undefined ? history.days[0]?.date ?? null : history.coverageStart;
  return start !== null && day.date >= start ? day : null;
}
