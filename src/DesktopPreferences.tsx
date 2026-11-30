import { useEffect, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { m } from './i18n';

export function DesktopPreferences() {
  const [enabled, setEnabled] = useState<boolean>();
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState('');
  async function read() {
    setBusy(true); setStatus('');
    try { setEnabled(await invoke<boolean>('startup_enabled')); }
    catch { setEnabled(undefined); setStatus(m.settings.startup.unavailable); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (isTauri()) void read(); else setBusy(false); }, []);
  async function toggle() {
    if (enabled === undefined || busy) return;
    setBusy(true); setStatus('');
    try {
      const actual = await invoke<boolean>('set_startup_enabled', { enabled: !enabled });
      setEnabled(actual); setStatus(actual === !enabled ? actual ? m.settings.startup.on : m.settings.startup.off : m.settings.startup.unconfirmed);
    } catch {
      try { setEnabled(await invoke<boolean>('startup_enabled')); } catch { setEnabled(undefined); }
      setStatus(m.settings.startup.failed);
    } finally { setBusy(false); }
  }
  return <section><h2>{m.settings.startup.heading}</h2><label className="quick-check"><input type="checkbox" checked={enabled === true} disabled={!isTauri() || busy || enabled === undefined} onChange={() => void toggle()}/>{m.settings.startup.toggle}</label><p>{m.settings.startup.description}</p>
    {status && <p role="status">{status}</p>}{isTauri() && enabled === undefined && !busy && <button className="quick-text-button" onClick={() => void read()}>{m.settings.startup.checkAgain}</button>}
  </section>;
}
