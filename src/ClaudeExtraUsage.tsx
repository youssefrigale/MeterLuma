import type { Provider } from './model';
import { m } from './i18n';
import { currency as formatCurrency } from './i18n/runtime';

function currencyAmount(amount: number | null, currency: string | null, precision: number | null) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || !currency || !/^[A-Z]{3}$/.test(currency) || precision === null || !Number.isInteger(precision) || precision < 0 || precision > 6) return m.common.unavailable;
  return formatCurrency(amount, currency, { minimumFractionDigits: precision, maximumFractionDigits: precision });
}

export function ClaudeExtraUsage({ provider, now }: { provider: Provider; now: number }) {
  const extra = provider.claudeExtraUsage;
  if (!extra || provider.cached || provider.historyOnly || provider.fetchedAt === undefined || now < provider.fetchedAt || now - provider.fetchedAt > 300_000) return null;
  return <section className="quick-extra-usage" aria-label={m.provider.claudeExtra.label}><h3>{m.provider.claudeExtra.heading}</h3><dl>
    <div><dt>{m.provider.claudeExtra.spent}</dt><dd>{currencyAmount(extra.spent, extra.currency, extra.decimalPlaces)}</dd></div>
    <div><dt>{m.provider.claudeExtra.monthlyLimit}</dt><dd>{extra.monthlyLimit === null ? m.provider.claudeExtra.notReported : currencyAmount(extra.monthlyLimit, extra.currency, extra.decimalPlaces)}</dd></div>
  </dl><p>{m.provider.claudeExtra.note(extra.spent === null)}</p></section>;
}
