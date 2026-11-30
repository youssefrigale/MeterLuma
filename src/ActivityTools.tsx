import { AppSelect } from './AppSelect';
import { useState } from 'react';
import type { HistoryDays, Provider, Settings } from './model';
import { downloadUsage } from './exportUsage';
import { Icon } from './icons';
import { m } from './i18n';

export function ActivityTools({ settings, providers, update }: { settings: Settings; providers: Provider[]; update: (value: Partial<Settings>) => void }) {
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const csvReady = providers.some(provider => provider.history?.available);
  async function save(format: 'csv' | 'json') {
    setSaving(true); setStatus('');
    try { const saved = await downloadUsage(providers, settings.demo, format); setStatus(saved === false ? m.provider.exports.cancelled : m.provider.exports.created); }
    catch { setStatus(m.provider.exports.failed); }
    finally { setSaving(false); }
  }
  return <section className="panel feature-panel"><h2>{m.provider.exports.heading}</h2><div className="activity-tools"><label>{m.provider.exports.window}<AppSelect aria-label={m.provider.exports.window} value={settings.historyDays} onValueChange={value => update({ historyDays: Number(value) as HistoryDays })}>{[30, 90, 365].map(days => <option key={days} value={days}>{m.common.units.days(days)}</option>)}</AppSelect></label><button className="button" disabled={saving || !csvReady} aria-describedby={csvReady ? undefined : 'csv-unavailable'} onClick={() => void save('csv')}><Icon name="download" size={16}/>{m.provider.exports.csv}</button><button className="button" disabled={saving || !providers.length} onClick={() => void save('json')}><Icon name="download" size={16}/>{m.provider.exports.json}</button></div>
    {!csvReady && <p id="csv-unavailable">{m.provider.exports.csvNeedsHistory(providers.some(provider => provider.id === 'cursor'))}</p>}
    <p>{m.provider.exports.about}</p>{status && <p role="status">{status}</p>}</section>;
}
