import { coverage } from './coverage';
import { additionalProvider } from './additional/model';
import { localDate, providerNames, remainingPercent } from './format';
import type { Metric, Provider, UsageHistory } from './model';

const day = 86_400_000;
export type InsightSource = Pick<Provider, 'cached' | 'historyOnly' | 'history'> & { id: string };

function brandName(id: string) {
  return id === 'codex' || id === 'claude' || id === 'cursor' ? providerNames[id] : additionalProvider(id)?.name;
}

// Divide the remaining allowance by real time until reset. Local midnight can be
// 23 or 25 hours from the start of a day when the UTC offset changes.
export function dailyBudget(metric: Metric, now: number) {
  const { resetAt, usedPercent, label } = metric;
  if (label !== 'Weekly' && label !== 'Monthly') return;
  if (!resetAt || resetAt <= now || !Number.isFinite(resetAt) || !Number.isFinite(usedPercent)) return;
  const duration = resetAt - now;
  // Allow for changes in local UTC offset in calendar-based billing windows.
  const longestWindow = (label === 'Weekly' ? 7 : 31) * day + 3 * 3_600_000;
  if (duration > longestWindow) return;
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  return remainingPercent(usedPercent) * Math.min(1, (midnight - now) / duration);
}

// Only project safe fields onto the image. No profile names, plans, paths,
// model identifiers, reset timestamps or raw provider responses.
export type UsageCard = { brand: string } & (
  | { kind: 'limit'; window: 'Weekly' | 'Session' | 'Monthly'; left: number }
  | { kind: 'tokens'; days: number[]; start: string; end: string }
);

function tokenCard(brand: string, now: number, history?: UsageHistory): UsageCard | undefined {
  if (!history?.available || history.partial || history.today !== localDate(new Date(now))) return;
  const { recorded } = coverage(history, history.days.slice(-7));
  if (recorded.length !== 7 || recorded[6].date !== history.today) return;
  const start = recorded[0].date;
  if (!recorded.every(({ date, totalTokens }, i) =>
    Date.parse(date) === Date.parse(start) + i * day && Number.isSafeInteger(totalTokens) && totalTokens >= 0)) return;
  return { brand, kind: 'tokens', days: recorded.map(row => row.totalTokens), start, end: history.today };
}

export function usageCards(provider: InsightSource, metric: Metric | undefined, now: number): UsageCard[] {
  const brand = brandName(provider.id);
  if (!brand) return [];
  const cards: UsageCard[] = [];
  if (metric && !provider.cached && !provider.historyOnly && Number.isFinite(metric.usedPercent)
    && (metric.resetAt === null || metric.resetAt > now)
    && (metric.label === 'Weekly' || metric.label === 'Monthly' || metric.label === 'Session')) {
    cards.push({ brand, kind: 'limit', window: metric.label, left: remainingPercent(metric.usedPercent) });
  }
  const tokens = tokenCard(brand, now, provider.history);
  if (tokens) cards.push(tokens);
  return cards;
}
