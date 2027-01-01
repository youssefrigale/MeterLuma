import { dayValue } from './coverage';
import type { UsageDay, UsageHistory } from './model';

const millisecondsPerDay = 86_400_000;

export function completeWeek(history: UsageHistory, weeksAgo = 0) {
  if (!history.available || history.partial) return;
  const end = history.days.length - weeksAgo * 7;
  if (end < 7) return;
  // Interpret the local date labels as UTC midnights only for calendar arithmetic.
  const last = Date.parse(history.today) - weeksAgo * 7 * millisecondsPerDay;
  const days = history.days.slice(end - 7, end);
  if (days.every((day, i) => dayValue(history, day) && Number.isSafeInteger(day.totalTokens)
      && day.totalTokens >= 0 && Date.parse(day.date) === last - (6 - i) * millisecondsPerDay)) return days;
}

const sum = (days: UsageDay[]) => days.reduce((total, day) => total + day.totalTokens, 0);

export function weeklyRecap(history: UsageHistory) {
  const week = completeWeek(history);
  const days = week ?? history.days.slice(-7).filter(day => dayValue(history, day));
  const previous = completeWeek(history, 1);
  const baseline = previous && sum(previous);
  const total = sum(days);
  const busiest = days.reduce<UsageDay | undefined>((peak, day) =>
    day.totalTokens > (peak?.totalTokens ?? 0) ? day : peak, undefined);
  return {
    total: days.length ? total : undefined, busiest, partial: !week,
    change: week && baseline ? (total - baseline) / baseline : undefined,
    model: week && total > 0 ? history.weeklyTopModel : undefined,
  };
}
