import { useState } from 'react';
import { defaults, type Settings } from './model';
import { m } from './i18n';

type OverviewLayout = Pick<Settings, 'expandedCards' | 'providerOrder' | 'additionalProviderOrder' | 'trayMetric'>;

export function OverviewLayoutSettings({ settings, update }: { settings: Settings; update: (layout: Partial<Settings>) => boolean }) {
  const [previous, setPrevious] = useState<OverviewLayout>();
  const [status, setStatus] = useState('');
  const changed = !!settings.additionalProviderOrder?.length || !!settings.expandedCards?.length || settings.providerOrder.join(',') !== defaults.providerOrder.join(',') || (settings.trayMetric ?? 'session') !== 'session';
  function restore() {
    setStatus('');
    const before = { expandedCards: [...settings.expandedCards ?? []], providerOrder: [...settings.providerOrder], additionalProviderOrder: [...settings.additionalProviderOrder ?? []], trayMetric: settings.trayMetric };
    if (update({ expandedCards: [], providerOrder: [...defaults.providerOrder], additionalProviderOrder: [], trayMetric: 'session' })) {
      setPrevious(before); setStatus(m.settings.layout.restored);
    }
  }
  function undo() {
    setStatus('');
    if (previous && update(previous)) { setPrevious(undefined); setStatus(m.settings.layout.undone); }
  }
  return <section><h2>{m.settings.layout.heading}</h2><p>{m.settings.layout.description}</p><button className="quick-text-button" disabled={!changed} onClick={restore}>{m.settings.layout.restore}</button><p>{m.settings.layout.restoreDescription}</p>{status && <p role="status">{status}</p>}{previous && <button className="quick-text-button" onClick={undo}>{m.settings.layout.undo}</button>}</section>;
}
