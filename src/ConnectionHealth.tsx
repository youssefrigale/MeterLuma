import { formatDateTime } from './format';
import { m } from './i18n';
import type { Settings } from './model';
import type { ConnectionHealth as Health } from './useUsageSchedule';

export function ConnectionHealth({ health, settings, retry, disabled }: { health: Health; settings: Settings; retry: () => void; disabled: boolean }) {
  const labels = m.provider.health;
  const time = (stamp?: number) => stamp === undefined ? m.common.unavailable : formatDateTime(stamp, settings.timeFormat);
  return <details className="connection-health"><summary aria-label={labels.heading} title={labels.heading}>{labels.short}</summary>
    <dl className="connection-health-values">
      <div><dt>{labels.attempt}</dt><dd>{time(health.attemptedAt)}</dd></div>
      <div><dt>{labels.success}</dt><dd>{time(health.lastSuccessAt)}</dd></div>
      <div><dt>{labels.next}</dt><dd>{time(health.nextRefreshAt)}</dd></div>
    </dl>
    <div className="quick-provider-links"><button disabled={disabled} onClick={retry}>{labels.refresh}</button></div>
  </details>;
}
