import { useEffect, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { m } from './i18n';

export function PinnedPanelSettings() {
  const [pinned, setPinned] = useState<boolean>();
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState('');
  async function read() {
    setBusy(true); setStatus('');
    try { setPinned(await invoke<boolean>('panel_pinned')); }
    catch { setStatus(m.settings.pinned.unavailable); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (isTauri()) void read(); else setBusy(false); }, []);
  async function toggle() {
    if (busy || pinned === undefined) return;
    setBusy(true); setStatus('');
    try { setPinned(await invoke<boolean>('set_panel_pinned', { pinned: !pinned })); }
    catch {
      try { setPinned(await invoke<boolean>('panel_pinned')); } catch { setPinned(undefined); }
      setStatus(m.settings.pinned.failed);
    }
    finally { setBusy(false); }
  }
  return <section><h2>{m.settings.pinned.heading}</h2><label className="quick-check"><input type="checkbox" checked={pinned === true} disabled={!isTauri() || busy || pinned === undefined} onChange={() => void toggle()}/>{m.settings.pinned.toggle}</label><p>{m.settings.pinned.description}</p>{status && <p role="status">{status}</p>}{isTauri() && pinned === undefined && !busy && <button className="quick-text-button" onClick={() => void read()}>{m.settings.pinned.checkAgain}</button>}</section>;
}
