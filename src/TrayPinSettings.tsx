import { AppSelect } from './AppSelect';
import { m, nativeText } from './i18n';
import { pinnedTrayReading, quotaConnections } from './trayPin';
import type { Provider, Settings } from './model';
import type { AdditionalResult } from './additional/model';

export function TrayPinSettings({ settings, update, providers, additional }: {
  settings: Settings; update: (changes: Partial<Settings>) => boolean; providers: Provider[]; additional: AdditionalResult[];
}) {
  const text = m.settings.pin;
  const pin = settings.trayPin;
  const connections = quotaConnections(settings);
  const selected = pin && JSON.stringify([pin.provider, pin.connection]);
  const labels = pin ? pinnedTrayReading(pin, providers, additional, settings, Date.now()).metrics.map(metric => metric.label) : [];
  if (pin?.metric && !labels.includes(pin.metric)) labels.push(pin.metric);
  return <section className="quick-menu-bar-providers"><h2>{text.heading}</h2><div className="feature-form">
    <label>{text.account}<AppSelect aria-label={text.account} value={selected ?? ''} onValueChange={value => {
      const row = connections.find(row => JSON.stringify([row.provider, row.connection]) === value);
      update({ trayPin: row && { provider: row.provider, connection: row.connection } });
    }}><option value="">{text.follow}</option>
      {pin && !connections.some(row => row.connection === pin.connection && row.provider === pin.provider) && <option value={selected}>{m.panel.tray.usageUnavailable}</option>}
      {connections.map(row => { const key = JSON.stringify([row.provider, row.connection]); return <option value={key} key={key}>{row.name}</option>; })}
    </AppSelect></label>
    {pin && <label>{text.meter}<AppSelect aria-label={text.meter} value={pin.metric ?? ''} onValueChange={value => update({ trayPin: { ...pin, metric: value || undefined } })}>
      <option value="">{m.settings.trayMetric.heading}</option>
      {[...new Set(labels)].map(label => <option value={label} key={label}>{nativeText(label)}</option>)}
    </AppSelect></label>}
  </div></section>;
}
