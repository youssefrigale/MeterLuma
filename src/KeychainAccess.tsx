import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Modal } from './Modal';
import { m } from './i18n';

export const keychainLocked = (error?: string) => error?.startsWith('Saved connection is locked.') ?? false;

export function KeychainAccess({ connectionId, name, error, onUnlocked, label = m.connections.keychain.unlockSaved }: { connectionId: string; name: string; error?: string; onUnlocked: () => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  async function unlock() {
    setBusy(true); setFailure('');
    try {
      await invoke('unlock_saved_connection', { connectionId });
      setOpen(false); onUnlocked();
    } catch { setFailure(m.connections.keychain.denied); }
    finally { setBusy(false); }
  }
  if (!keychainLocked(error)) return null;
  return <>
    <button className="text-button" aria-label={m.connections.keychain.unlockLabel(name)} onClick={() => { setFailure(''); setOpen(true); }}>{label}</button>
    {open && <Modal title={m.connections.keychain.title(name)} dismissible={!busy} onClose={() => setOpen(false)}>
      <p className="modal-intro">{m.connections.keychain.intro(name)}</p>
      <p className="quick-info">{m.connections.keychain.continueNote}</p>
      <p className="quick-info">{m.connections.keychain.allowNote}</p>
      {failure && <p className="quick-info" role="alert">{failure}</p>}
      <button className="button primary full-width" disabled={busy} onClick={() => void unlock()}>{busy ? m.connections.keychain.waiting : m.connections.keychain.continue}</button>
    </Modal>}
  </>;
}
