import { useState } from 'react';
import type { Settings } from './model';
import type { LiveResult } from './useLiveProviders';
import type { AdditionalResult } from './additional/model';
import { diagnosticReport } from './diagnosticReport';
import { clearLookupDiagnostics } from './lookupDiagnostics';
import { saveDocument } from './saveDocument';
import { m } from './i18n';

export function DiagnosticTools({ settings, core, additional }: { settings: Settings; core: LiveResult[]; additional: AdditionalResult[] }) {
  const capture = () => diagnosticReport(settings, core, additional);
  const [report, setReport] = useState(capture);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  async function save() {
    setSaving(true); setStatus('');
    try { setStatus(await saveDocument('diagnostics', JSON.stringify(report, null, 2)) ? m.settings.diagnostics.saved : m.settings.diagnostics.exportCancelled); }
    catch { setStatus(m.settings.diagnostics.exportFailed); }
    finally { setSaving(false); }
  }
  const text = m.settings.diagnostics;
  return <div className="diagnostic-tools quick-help-section"><h3>{text.heading}</h3><p>{text.description}</p>
    <details><summary>{text.preview}</summary><pre className="diagnostic-preview">{JSON.stringify(report, null, 2)}</pre></details>
    <div className="activity-tools"><button className="button" disabled={saving} onClick={() => void save()}>{text.export}</button><button className="button" disabled={saving} onClick={() => { setReport(capture()); setStatus(text.updated); }}>{text.refresh}</button></div>
    <button className="quick-help-link quick-help-quiet" disabled={saving} onClick={() => { clearLookupDiagnostics(); setReport(capture()); setStatus(text.cleared); }}>{text.clear}</button>
    {status && <p role="status">{status}</p>}
  </div>;
}
