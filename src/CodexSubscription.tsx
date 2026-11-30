import type { Provider, Settings } from './model';
import { formatDateTime, planLabel } from './format';
import { m, nativeText } from './i18n';

export function CodexSubscription({ provider, settings }: { provider: Provider; settings: Settings }) {
  const account = provider.codexAccount;
  const credits = account?.credits;
  const balance = credits?.unlimited === true ? m.provider.codex.unlimited : typeof credits?.balance === 'number' && Number.isFinite(credits.balance) && credits.balance >= 0
    ? m.provider.codex.credits(credits.balance)
    : credits?.hasCredits === false ? m.provider.codex.noCredits : credits?.hasCredits === true ? m.provider.codex.balanceUnknown : m.common.unavailable;
  const resets = account?.availableResets;
  const usage = account?.includedUsageAllowed;
  const rows = <dl>
      <div><dt>{m.provider.codex.includedUsage}</dt><dd>{usage === true ? m.provider.codex.available : usage === false ? m.provider.codex.notAvailable : m.common.unavailable}</dd></div>
      <div><dt>{m.provider.codex.resets}</dt><dd>{typeof resets === 'number' && Number.isSafeInteger(resets) && resets >= 0 ? m.provider.codex.resetsAvailable(resets) : m.common.unavailable}</dd></div>
      <div><dt>{m.provider.codex.creditsHeading}</dt><dd>{balance}</dd></div>
    </dl>;
  const hasDetails = credits != null || resets != null || usage != null;
  return <section className={`quick-subscription${hasDetails ? '' : ' quick-subscription-compact'}`} aria-label={provider.cached ? m.provider.codex.cachedLabel : m.provider.codex.label}>
    {hasDetails && rows}
    <details><summary>{provider.cached ? m.provider.codex.cachedDetails : m.provider.codex.details}{!hasDetails && m.provider.codex.unavailableSuffix}</summary>{!hasDetails && rows}<dl>
      <div><dt>{m.provider.codex.plan}</dt><dd>{provider.plan === 'Local history' ? m.common.unavailable : nativeText(planLabel(provider))}</dd></div>
      <div><dt>{m.provider.codex.connection}</dt><dd>{provider.tokenOnly ? m.provider.codex.accountToken : m.provider.codex.localSignIn}</dd></div>
      {typeof provider.fetchedAt === 'number' && <div><dt>{provider.cached ? m.provider.codex.cachedAt : m.provider.codex.updated}</dt><dd>{formatDateTime(provider.fetchedAt, settings.timeFormat)}</dd></div>}
    </dl><p>{m.provider.codex.note}</p></details>
  </section>;
}
