import { useState } from 'react';
import type { Settings } from './model';
import { LEGAL_VERSION, hasClaudeUsageConsent } from './legal';
import { Modal } from './Modal';
import { m } from './i18n';

export function ClaudeUsageAccess({ settings, update, onChange }: { settings: Settings; update: (settings: Partial<Settings>) => void; onChange: () => void }) {
  const [notice, setNotice] = useState(false);
  const enabled = hasClaudeUsageConsent(settings);
  function enable() {
    const selected = settings.liveProviders.includes('claude') || settings.profiles.some(profile => profile.providerId === 'claude' && !profile.paused);
    update({ legalVersion: LEGAL_VERSION, claudeLive: true, liveProviders: selected ? settings.liveProviders : [...settings.liveProviders, 'claude'], enabled: [...new Set([...settings.enabled, 'claude' as const])], ignoredLocalProviders: (settings.ignoredLocalProviders ?? []).filter(id => id !== 'claude') });
    onChange(); setNotice(false);
  }
  return <>
    <button className="text-button" onClick={() => { if (enabled) { update({ claudeLive: false }); onChange(); } else setNotice(true); }}>{enabled ? m.connections.claudeAccess.historyOnly : m.connections.claudeAccess.enable}</button>
    {notice && <Modal title={m.connections.claudeAccess.enable} onClose={() => setNotice(false)}>
      <p className="modal-intro">{m.connections.claudeAccess.intro}</p>
      <p className="modal-note">{m.common.claudeLive}</p>
      <p className="modal-note">{m.connections.claudeAccess.note}</p>
      <button className="button primary full-width" onClick={enable}>{m.connections.claudeAccess.confirm}</button>
    </Modal>}
  </>;
}
