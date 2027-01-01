// Pure display helpers. No import.meta here, so Node-side tests can import this module.
import type { Metric, Provider, ProviderId, Settings } from './model';
import { m } from './i18n';
import { activeLocale } from './i18n/runtime';

export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
export const LOW_ALLOWANCE_REMAINING = 25;
export const providerNames: Record<ProviderId, string> = { claude: 'Claude', codex: 'Codex', cursor: 'Cursor' };
// Neutral grays only; provider brand colors are never shown.
export const neutralColors: Record<ProviderId, string> = { claude: '#515157', codex: '#85858c', cursor: '#b8b8bf' };

export function planLabel(provider: Pick<Provider, 'id' | 'plan'>): string {
  if (provider.id !== 'codex') return provider.plan;
  const labels: Record<string, string> = { free: 'Free', go: 'Go', plus: 'Plus', pro: 'Pro', prolite: 'Pro 5x', promax: 'Pro Max', team: 'Team', business: 'Business', self_serve_business_prolite: 'Business Premium', enterprise: 'Enterprise', edu: 'Edu', unknown: m.common.subscriptionPlan };
  return labels[provider.plan.toLowerCase()] ?? provider.plan.replaceAll('_', ' ');
}

type TimeFormat = Settings['timeFormat'];
const clock = (timeFormat: TimeFormat): Intl.DateTimeFormatOptions => timeFormat === 'auto' ? {} : { hourCycle: timeFormat === '12' ? 'h12' : 'h23' };
export function formatTime(value: number, timeFormat: TimeFormat) { return new Date(value).toLocaleTimeString(activeLocale(), { hour: 'numeric', minute: '2-digit', ...clock(timeFormat) }); }
export function formatDateTime(value: number, timeFormat: TimeFormat) { return new Date(value).toLocaleString(activeLocale(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...clock(timeFormat) }); }
// History dates are local calendar days (YYYY-MM-DD); format them without a time-zone shift.
export const localDate = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
export function formatDay(date: string, includeYear = false) { const [year, month, day] = date.split('-').map(Number); return new Date(year, month - 1, day).toLocaleDateString(activeLocale(), { month: 'short', day: 'numeric', ...(includeYear && { year: 'numeric' }) }); }
export const count = (value: number) => value.toLocaleString(activeLocale());
export const short = (value: number) => new Intl.NumberFormat(activeLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(value);
export const plural = (value: number, word: string) => `${value} ${word}${value === 1 ? '' : 's'}`;
export function quotaPercent(value: number) {
  if (value > 0 && value < 0.1) return '<' + (0.1).toLocaleString(activeLocale());
  if (value > 99.9 && value < 100) return '>' + (99.9).toLocaleString(activeLocale());
  return value.toLocaleString(activeLocale(), { maximumFractionDigits: 1 });
}

export const remainingPercent = (usedPercent: number) => Math.min(100, Math.max(0, 100 - usedPercent));
// The native menu-bar title takes a whole number. Like quotaPercent, it never shows 0 while
// allowance remains or 100 once any of it is used.
export function wholeRemainingPercent(usedPercent: number) {
  const remaining = remainingPercent(usedPercent);
  return remaining > 0 && remaining < 100 ? Math.min(99, Math.max(1, Math.round(remaining))) : remaining;
}

export function countdown(resetAt: number | null, now: number): string {
  if (resetAt === null) return m.common.reset.unavailable;
  const minutes = Math.max(0, Math.ceil((resetAt - now) / 60_000));
  if (!minutes) return m.common.reset.due;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return days ? m.common.duration.daysHours(days, hours) : hours ? m.common.duration.hoursMinutes(hours, minutes % 60) : m.common.duration.minutes(minutes);
}
export function resetText(metric: Metric, now: number, settings: Pick<Settings, 'resetStyle' | 'timeFormat'>) {
  const reset = countdown(metric.resetAt, now);
  if (metric.resetAt === null) return reset;
  if (metric.resetAt <= now) return m.common.reset.dueRefresh;
  return settings.resetStyle === 'absolute' ? m.common.reset.at(formatDateTime(metric.resetAt, settings.timeFormat)) : m.common.reset.in(reset);
}
// Cached quota windows that have already reset are no longer meaningful.
export function visibleMetrics(provider: Pick<Provider, 'cached' | 'fetchedAt' | 'metrics'>, now: number) {
  if (!provider.cached) return provider.metrics;
  const fetched = provider.fetchedAt ?? 0;
  if (now < fetched || now > fetched + 86_400_000) return [];
  return provider.metrics.filter(metric => (metric.resetAt ?? (fetched + 300_001)) > now);
}
