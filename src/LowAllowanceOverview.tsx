import { LOW_ALLOWANCE_REMAINING, count, quotaPercent, remainingPercent, resetText } from './format';
import { m, nativeText } from './i18n';
import { Icon } from './icons';
import type { Settings } from './model';
import type { NotificationReading } from './notificationPolicy';
import { quotaConnections } from './trayPin';

type Account = ReturnType<typeof quotaConnections>[number];

type Props = {
  readings: NotificationReading[];
  settings: Settings;
  now: number;
  open: (account: Account) => void;
};

function lowestWindows(readings: NotificationReading[]) {
  const accounts = new Map<string, NotificationReading>();
  for (const reading of readings) {
    if (remainingPercent(reading.usedPercent) > LOW_ALLOWANCE_REMAINING) continue;
    const key = JSON.stringify([reading.providerId, reading.connection]);
    const previous = accounts.get(key);
    if (!previous || reading.usedPercent > previous.usedPercent) accounts.set(key, reading);
  }
  // Stable sort preserves the configured sidebar order for equally low accounts.
  return [...accounts.values()].sort((a, b) => remainingPercent(a.usedPercent) - remainingPercent(b.usedPercent));
}

export function LowAllowanceOverview({ readings, settings, now, open }: Props) {
  const windows = lowestWindows(readings);
  if (!windows.length) return null;
  const accounts = quotaConnections(settings);
  const rows = windows.flatMap(reading => {
    const account = accounts.find(row => row.provider === reading.providerId && row.connection === reading.connection);
    if (!account) return [];
    return <button key={JSON.stringify([account.provider, account.connection])} onClick={() => open(account)}>
      <span className="allowance-account"><bdi title={account.name}>{account.name}</bdi><small>{nativeText(reading.label)}{reading.resetAt !== null && <> · {resetText(reading, now, settings)}</>}</small></span>
      <strong>{m.common.percentLeft(quotaPercent(remainingPercent(reading.usedPercent)))}</strong><Icon name="chevron" size={13}/>
    </button>;
  });
  if (!rows.length) return null;
  return <section className="low-allowances" aria-labelledby="low-allowances-title">
    <h2 id="low-allowances-title">{m.panel.overview.lowAllowances}</h2>
    {rows.slice(0, 3)}
    {rows.length > 3 && <details><summary>{m.panel.overview.otherAccounts(count(rows.length - 3))}</summary>{rows.slice(3)}</details>}
  </section>;
}
