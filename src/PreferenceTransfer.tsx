import { useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import type { Settings } from './model';
import { displayPreferences, parsePreferenceFile, preferenceChanges, preferenceFile, preferenceName, type DisplayPreferences } from './preferenceFile';
import { saveDocument } from './saveDocument';
import { Modal } from './Modal';
import { m } from './i18n';

export function PreferenceTransfer({ settings, update }: { settings: Settings; update: (preferences: Partial<Settings>) => boolean }) {
  const [pending, setPending] = useState<DisplayPreferences>();
  const [undo, setUndo] = useState<{ before: DisplayPreferences; applied: DisplayPreferences }>();
  const [busy, setBusy] = useState(false);
  type BackupStatus = 'exported' | 'exportCancelled' | 'exportFailed' | 'importCancelled' | 'invalid' | 'imported' | 'undone' | 'notSaved';
  const [notice, setNotice] = useState<BackupStatus>();
  const status = notice === 'notSaved' ? m.panel.messages.settingsNotSaved : notice ? m.settings.backup[notice] : '';
  const fileInput = useRef<HTMLInputElement>(null);
  async function save() {
    setBusy(true); setNotice(undefined);
    try { setNotice(await saveDocument('preferences', preferenceFile(settings)) ? 'exported' : 'exportCancelled'); }
    catch { setNotice('exportFailed'); }
    finally { setBusy(false); }
  }
  async function read(readText: () => Promise<string | null>) {
    setBusy(true); setNotice(undefined); setPending(undefined);
    try { const text = await readText(); if (text === null) setNotice('importCancelled'); else setPending(parsePreferenceFile(text)); }
    catch { setNotice('invalid'); }
    finally { setBusy(false); }
  }
  function importFile(file?: File) {
    if (!file) return;
    void read(async () => { if (file.size > 65_536) throw new Error('Oversized file.'); return file.text(); });
  }
  function apply() {
    if (!pending) return;
    if (!update(pending)) { setNotice('notSaved'); return; }
    setUndo({ before: displayPreferences(settings), applied: pending }); setPending(undefined); setNotice('imported');
  }
  function undoImport() {
    if (!undo) return;
    // A later edit belongs to the user. Undo only fields that still hold the imported value.
    const current = displayPreferences(settings);
    const fields = preferenceChanges(settings, undo.before).filter(field => JSON.stringify(current[field]) === JSON.stringify(undo.applied[field]));
    const restore = Object.fromEntries(fields.map(field => [field, undo.before[field]]));
    if (!update(restore)) { setNotice('notSaved'); return; }
    setUndo(undefined); setNotice('undone');
  }
  const changes = pending ? preferenceChanges(settings, pending) : [];
  const text = m.settings.backup;
  return <section className="panel feature-panel"><h2>{text.heading}</h2><p>{text.description}</p>
    <div className="activity-tools"><button className="button" disabled={busy} onClick={() => void save()}>{text.export}</button><button className="button" disabled={busy} onClick={() => isTauri() ? void read(() => invoke<string | null>('open_preferences_import')) : fileInput.current?.click()}>{text.import}</button></div>
    {!isTauri() && <input ref={fileInput} type="file" accept=".json,application/json" hidden aria-label={text.fileLabel} onChange={event => { importFile(event.target.files?.[0]); event.target.value = ''; }}/>}
    {!pending && status && <p role="status">{status}</p>}
    {undo && <button className="quick-text-button" onClick={undoImport}>{text.undo}</button>}
    {pending && <Modal title={text.title} onClose={() => setPending(undefined)}><p className="modal-intro">{changes.length ? text.changes : text.unchanged}</p>{changes.length > 0 && <ul className="preference-changes">{changes.map(field => <li key={field}>{preferenceName(field)}</li>)}</ul>}<p className="quick-info">{text.kept}</p>{status && <p role="status">{status}</p>}<div className="dialog-actions legal-buttons"><button className="button primary" onClick={apply} disabled={!changes.length}>{text.apply}</button><button className="button" onClick={() => setPending(undefined)}>{m.common.cancel}</button></div></Modal>}
  </section>;
}
