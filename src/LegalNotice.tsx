import { useMemo, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { Modal } from './Modal';
import { LEGAL_VERSION, hasProviderConsent } from './legal';
import type { Settings } from './model';
import licenseText from '../LICENSE?raw';
import privacyText from '../PRIVACY.md?raw';
import noticesUrl from '../THIRD_PARTY_NOTICES.txt?url';
import { m } from './i18n';

// The notices file is several megabytes; render it in pages so the panel stays responsive.
export const NOTICE_PAGE = 200_000;
export function noticePages(text: string, size = NOTICE_PAGE) {
  const pages: string[] = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + size);
    if (end < text.length) { const line = text.lastIndexOf('\n', end); if (line > start) end = line + 1; }
    pages.push(text.slice(start, end)); start = end;
  }
  return pages;
}
const kilobytes = (value: number) => m.connections.legal.kilobytes(Math.ceil(value / 1000));

function Notices() {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(1);
  const pages = useMemo(() => text === null ? [] : noticePages(text), [text]);
  const visible = pages.slice(0, shown);
  const loaded = visible.reduce((sum, page) => sum + page.length, 0);
  return <details className="license-details" onToggle={event => {
    if (!event.currentTarget.open || text !== null) return;
    setFailed(false);
    void fetch(noticesUrl).then(response => { if (!response.ok) throw new Error(); return response.text(); }).then(setText).catch(() => setFailed(true));
  }}><summary>{m.connections.legal.notices}</summary>
    {failed ? <pre>{m.connections.legal.noticesFailed}</pre> : text === null ? <pre>{m.connections.legal.loadingNotices}</pre> : <>
      <div className="notices-viewer" role="region" tabIndex={0} aria-label={m.connections.legal.noticesLabel}>{visible.map((page, index) => <pre key={index}>{page}</pre>)}</div>
      <div className="notices-more"><span role="status">{m.connections.legal.showing(kilobytes(loaded), kilobytes(text.length))}</span>{shown < pages.length && <button className="button" onClick={() => setShown(value => value + 1)}>{m.connections.legal.showMore}</button>}</div>
    </>}
  </details>;
}

export function LegalMaterials() {
  return <><details className="license-details"><summary>{m.connections.legal.fullLicense}</summary><pre>{licenseText}</pre></details><details className="license-details"><summary>{m.connections.legal.privacy}</summary><pre>{privacyText}</pre></details><Notices/></>;
}

export function LicenseGate({ settings, update }: { settings: Settings; update: (value: Partial<Settings>) => void }) {
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  if (!isTauri() || hasProviderConsent(settings)) return null;
  return <Modal title={m.connections.legal.title} onClose={() => {}} dismissible={false}>
    <p className="modal-intro">{m.connections.legal.intro}</p>
    <LegalMaterials/>
    <label className="legal-agreement"><input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)}/>{m.connections.legal.agreement}</label>
    <div className="legal-buttons"><button className="button primary" disabled={!agreed} onClick={() => update({ legalVersion: LEGAL_VERSION })}>{m.connections.legal.agree}</button><button className="button" onClick={() => void invoke('quit_app').catch(() => setError(m.connections.legal.quitFailed))}>{m.connections.legal.quit}</button></div>
    {error && <p role="status">{error}</p>}
  </Modal>;
}
