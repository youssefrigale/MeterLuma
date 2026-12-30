import { useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import type { ProviderId, Settings, SettingsUpdate } from './model';
import type { LiveResult } from './useLiveProviders';
import { Icon } from './icons';
import { Modal } from './Modal';
import { ProviderLogo } from './ProviderLogo';
import { AccountProfiles } from './AccountProfiles';
import { TokenConnection } from './TokenConnection';
import { KeychainAccess } from './KeychainAccess';
import { providerNames } from './format';
import { m } from './i18n';
import { NotAffiliated, UnofficialBadge, UnofficialNote } from './ProviderNotes';
import { ClaudeUsageAccess } from './ClaudeUsageAccess';
import { hasClaudeUsageConsent } from './legal';
import { useProviderReorder } from './useProviderReorder';

import { changeConnection, finishCredentialRemoval } from './connectionChange';

const providerIds: ProviderId[] = ['claude', 'codex', 'cursor'];
// Read at render time, so the text follows the chosen language.
const connectDetail = (id: ProviderId) => id === 'claude' ? `${m.common.claudeLocal} ${m.connections.core.connectDetail.claude}` : m.connections.core.connectDetail[id];

export function QuickConnections({ settings, update, results, onTokenChange }: { settings: Settings; update: (value: SettingsUpdate) => boolean; results: LiveResult[]; onTokenChange: (id: ProviderId) => void }) {
  const [pending, setPending] = useState<ProviderId | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [error, setError] = useState('');
  const tokenProviders = settings.tokenProviders ?? [];
  const reorder = useProviderReorder(settings.providerOrder, ids => update({ providerOrder: ids as ProviderId[] }));
  async function disconnect(id: ProviderId) {
    setError('');
    const patch = (current: Settings) => ({ liveProviders: current.liveProviders.filter(value => value !== id), ignoredLocalProviders: [...new Set([...(current.ignoredLocalProviders ?? []), id])] });
    try {
      if (tokenProviders.includes(id)) await changeConnection('forget_account_token', { providerId: id }, update, patch);
      else if (!update(patch)) throw m.panel.messages.settingsNotSaved;
      onTokenChange(id);
    } catch (reason) { setError(reason === m.panel.messages.settingsNotSaved ? reason : m.connections.core.removeTokenFailed); }
  }
  function connectionState(id: ProviderId) {
    const state = m.connections.core.state;
    if (settings.demo) return settings.enabled.includes(id) ? state.sampleEnabled : state.notConnected;
    const tokenMode = tokenProviders.includes(id);
    const accounts = tokenMode ? 0 : settings.profiles.filter(profile => profile.providerId === id && !profile.paused).length;
    if (!settings.liveProviders.includes(id)) return accounts ? state.localAccountsConnected(accounts) : state.notConnected;
    const result = results.find(row => row.key === (tokenMode ? `token-${id}` : id));
    if (id === 'claude' && !hasClaudeUsageConsent(settings)) return result?.provider?.history?.available ? state.localHistory : result?.loading ? state.readingLocalHistory : state.localProfile;
    if (result?.provider?.cached) return result.quotaFailure?.code === 'rate_limited' ? state.rateLimitedCached : state.cachedQuotas;
    if (result?.provider?.fetchedAt) return tokenMode ? state.connectedWithToken : state.connected;
    if (tokenMode) return result?.loading ? state.readingLimits : result?.error ? state.tokenNeedsAttention : state.tokenSelected;
    return result?.quotaFailure?.code === 'rate_limited' ? state.localProfileRateLimited : state.localProfile;
  }
  async function connect(id: ProviderId) {
    const patch = (current: Settings) => ({ demo: false, ...(current.tokenProviders?.includes(id) ? { profiles: current.profiles.map(row => row.providerId === id ? { ...row, paused: true } : row) } : {}), liveProviders: [...new Set([...current.liveProviders, id])], tokenProviders: (current.tokenProviders ?? []).filter(value => value !== id), ignoredLocalProviders: (current.ignoredLocalProviders ?? []).filter(value => value !== id), enabled: [...new Set([...current.enabled, id])] });
    setTokenBusy(true); setError('');
    try {
      if (isTauri() && tokenProviders.includes(id)) {
        if (settings.liveProviders.includes(id)) {
          const found = await invoke<ProviderId[]>('discover_local_providers', { providerIds: [id] });
          if (!found.includes(id)) { setError(m.connections.localUnavailable); return; }
        }
        await changeConnection('forget_account_token', { providerId: id }, update, patch);
      }
      else if (!update(isTauri() ? patch : { demo: true })) throw m.panel.messages.settingsNotSaved;
      onTokenChange(id); setPending(null);
    } catch (reason) { setError(reason === m.panel.messages.settingsNotSaved ? reason : m.connections.core.removeTokenFailed); }
    finally { setTokenBusy(false); }
  }
  return <div className="quick-connections">
    <p className="quick-info quick-connections-intro">{isTauri() ? m.connections.core.intro : m.connections.core.previewIntro}</p>
    <ul className="quick-connection-list" ref={reorder.list} aria-label={m.connections.core.listLabel}>{settings.providerOrder.map(id => {
      const name = providerNames[id];
      const connected = settings.liveProviders.includes(id);
      return <li className="quick-connection" key={id} {...reorder.rowProps(id)}>
        <button className="provider-reorder-handle" {...reorder.handleProps(id, name)}><Icon name="drag" size={16}/></button>
        <span className="quick-connection-logo"><ProviderLogo id={id} size={id === 'codex' ? 56 : 28}/></span>
        <div className="quick-connection-copy">
          <div className="quick-connection-title"><h2>{name}</h2>{id === 'cursor' && <UnofficialBadge/>}</div>
          <span className="quick-connection-state">{connectionState(id)}</span>
        </div>
        <button className="quick-connection-action" data-connect={!connected} aria-label={(connected ? m.connections.disconnectProvider : m.connections.connectProvider)(name)} onClick={() => { setError(''); if (connected) void disconnect(id); else setPending(id); }}>{connected ? m.connections.disconnect : m.connections.connect}</button>
        {(id === 'claude' && isTauri() || connected && tokenProviders.includes(id)) && <div className="quick-connection-options">
          {id === 'claude' && isTauri() && <ClaudeUsageAccess settings={settings} update={update} onChange={() => onTokenChange('claude')}/>}
          {connected && tokenProviders.includes(id) && <button className="text-button" aria-label={m.connections.core.replaceTokenLabel(name)} onClick={() => { setError(''); setPending(id); }}>{m.connections.core.replaceToken}</button>}
          {connected && tokenProviders.includes(id) && <KeychainAccess connectionId={id} name={name} error={results.find(row => row.key === `token-${id}`)?.error} onUnlocked={() => onTokenChange(id)}/>}
        </div>}
        {settings.pendingCredentialRemovals?.includes(id) && !(connected && tokenProviders.includes(id)) && <button className="text-button" onClick={() => void finishCredentialRemoval(id, false, update).catch(() => setError(m.connections.core.removeTokenFailed))}>{m.connections.finishRemoval}</button>}
      </li>;
    })}</ul>
    <span className="reorder-announcement" role="status">{reorder.announcement}</span>
    {error && !pending && <p className="quick-info" role="alert">{error}</p>}
    <AccountProfiles settings={settings} update={update}/>
    <details className="quick-connection-help"><summary>{m.connections.core.aboutSummary}</summary>
    <p className="quick-info">{isTauri() ? m.connections.core.aboutBody : m.connections.core.aboutPreview}</p>
    <dl className="quick-connection-descriptions">{providerIds.map(id => <div key={id}><dt>{providerNames[id]}</dt><dd>{id === 'claude' && hasClaudeUsageConsent(settings) ? m.connections.core.claudeLiveDescription : m.connections.core.descriptions[id]}{id === 'cursor' && <p>{m.common.cursorUnofficial}</p>}</dd></div>)}</dl>
    <p className="quick-info"><Icon name="check" size={13}/> {settings.demo ? m.connections.core.demoNote : `${m.connections.core.signInsNote} ${hasClaudeUsageConsent(settings) ? m.connections.core.claudeLiveNote : m.connections.core.claudeLocalNote}`}</p>
    <NotAffiliated className="quick-info"/>
    </details>
    {pending && <Modal dismissible={!tokenBusy} title={isTauri() ? m.connections.connectProvider(providerNames[pending]) : m.connections.core.desktopTitle} onClose={() => { if (!tokenBusy) setPending(null); }}>
      <p className="modal-intro">{isTauri() ? m.connections.core.connectIntro[pending] : m.connections.core.desktopIntro}</p>
      <div className="notice compact"><Icon name="info"/><p>{isTauri() ? pending === 'claude' && hasClaudeUsageConsent(settings) ? m.common.claudeLive : connectDetail(pending) : m.connections.core.previewNote}</p></div>
      {isTauri() && pending === 'cursor' && <UnofficialNote className="modal-note"/>}
      {error && <p className="quick-info" role="alert">{error}</p>}
      <button className="button primary full-width" disabled={tokenBusy} onClick={() => connect(pending)}>{isTauri() ? settings.liveProviders.includes(pending) && tokenProviders.includes(pending) ? m.connections.switchToProfile : m.connections.core.useLocalProfile : m.connections.core.exploreSample} <Icon name="arrow" size={16}/></button>
      {isTauri() && pending !== 'claude' && <details className="license-details" open={tokenProviders.includes(pending) && settings.liveProviders.includes(pending)}><summary>{m.connections.core.advancedToken}</summary><TokenConnection key={pending} providerId={pending} onBusy={setTokenBusy} connect={async (token, accountId) => {
        await changeConnection('connect_account_token', { providerId: pending, token, accountId }, update, () => ({}));
        onTokenChange(pending); setPending(null);
      }}/></details>}
    </Modal>}
  </div>;
}
