import { AppSelect } from '../AppSelect';
import { changeConnection, finishCredentialRemoval } from '../connectionChange';
import { useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import type { Settings, SettingsUpdate } from '../model';
import { Modal } from '../Modal';
import { Icon } from '../icons';
import { hasProviderConsent } from '../legal';
import { additionalCatalog, type AdditionalResult } from './model';
import { AdditionalLogo } from './AdditionalLogo';
import { snapshotFromNative } from './useAdditionalProviders';
import { orderedAdditional } from '../providerOrder';
import { useProviderReorder } from '../useProviderReorder';
import { KeychainAccess } from '../KeychainAccess';
import { m, nativeText } from '../i18n';

export function AdditionalConnections({ settings, update, results, refresh }: { settings: Settings; update: (update: SettingsUpdate) => boolean; results: AdditionalResult[]; refresh: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<string | null>(null); const [token, setToken] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [label, setLabel] = useState(''); const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const providers = orderedAdditional(additionalCatalog.filter(provider => provider.state === 'ready' || settings.additionalConnections?.some(connection => connection.id === provider.id)), settings.additionalProviderOrder);
  const reorder = useProviderReorder(providers.map(provider => provider.id), additionalProviderOrder => update({ additionalProviderOrder }));
  const term = search.trim().toLowerCase();
  const matches = (provider: typeof providers[number]) => {
    const connection = settings.additionalConnections?.find(connection => connection.id === provider.id);
    const searchable = [provider.name, provider.id, connection?.label ?? ''];
    if (!searchable.some(value => value.toLowerCase().includes(term))) return false;
    if (filter === 'all') return true;
    if (filter === 'connected') return !!connection;
    if (filter === 'attention') return !!connection && results.some(row => row.id === provider.id && row.error);
    return filter === provider.source && provider.state === 'ready';
  };
  const filtered = providers.filter(matches);
  const websiteOnly = additionalCatalog.filter(provider => provider.state !== 'ready' && !providers.includes(provider) && matches(provider));
  const spec = providers.find(provider => provider.id === selected);
  function choose(id: string) {
    const provider = providers.find(provider => provider.id === id)!;
    setSelected(id); setToken(''); setIdentifier(''); setLabel(settings.additionalConnections?.find(connection => connection.id === id)?.label ?? provider.name); setAcknowledged(false); setError('');
  }
  async function disconnect(id: string) {
    if (removing) return;
    setRemoving(id); setError('');
    try { await changeConnection('forget_additional_provider', { providerId: id }, update, current => ({ additionalConnections: current.additionalConnections?.filter(connection => connection.id !== id) })); refresh(id); }
    catch (reason) { setError(reason === m.panel.messages.settingsNotSaved ? reason : m.connections.additional.removeFailed); }
    finally { setRemoving(null); }
  }
  async function dashboard(id: string) {
    try { await invoke('open_provider_page', { providerId: id, page: 'usage' }); }
    catch { setError(m.connections.additional.dashboardFailed); }
  }
  async function connect(event: React.FormEvent) {
    event.preventDefault(); if (!spec || !acknowledged || !hasProviderConsent(settings)) return;
    setBusy(true); setError(''); const credential = spec.credentialScope ? JSON.stringify({ accessToken: token, [spec.credentialScope.field]: identifier.trim() }) : token; setToken(''); setIdentifier('');
    try {
      // The modal waits for secure storage; a UI timeout cannot cancel a native key replacement.
      const accountLabel = label.replace(/[\x00-\x1f\x7f]/g, '').trim() || spec.name;
      await changeConnection('connect_additional_provider', { providerId: spec.id, token: credential }, update, current => ({
        demo: false, additionalConnections: [...(current.additionalConnections ?? []).filter(connection => connection.id !== spec.id), { id: spec.id, label: accountLabel, consentVersion: 1, enabled: true }],
      }), { label: accountLabel, validate: value => snapshotFromNative(value, spec.id) });
      refresh(spec.id); setSelected(null);
    } catch (reason) { setError(reason && typeof reason === 'object' && 'message' in reason && typeof reason.message === 'string' ? reason.message : typeof reason === 'string' ? reason : m.connections.additional.connectFailed); }
    finally { setBusy(false); }
  }
  return <section className="additional-connections"><details className="license-details"><summary>{m.connections.additional.summary}</summary><p className="quick-info">{m.connections.additional.intro}</p>
    <div className="provider-picker-tools">
      <input type="search" aria-label={m.connections.searchProviders} placeholder={m.connections.searchProviders} value={search} onChange={event => setSearch(event.target.value)}/>
      <AppSelect aria-label={m.connections.filterProviders} value={filter} onValueChange={setFilter}>{Object.entries(m.connections.providerFilters).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</AppSelect>
    </div>
    {!filtered.length && !websiteOnly.length && <p role="status" className="quick-info">{m.connections.noMatchingProviders}</p>}
    <span className="reorder-announcement" role="status">{reorder.announcement}</span>
    <ul className="provider-picker-list" aria-label={m.connections.additional.listLabel} ref={reorder.list}>{filtered.map(provider => {
      const connected = !!settings.additionalConnections?.some(connection => connection.id === provider.id);
      const result = results.find(result => result.id === provider.id);
      const status = connected && (result?.loading ? m.connections.additional.readingUsage : result?.error ? m.connections.additional.needsAttention : '');
      return <li className="provider-picker-row" data-connected={connected} key={provider.id} {...reorder.rowProps(provider.id)}>
        {!term && filter === 'all' && <button className="provider-reorder-handle" {...reorder.handleProps(provider.id, provider.name)}><Icon name="drag" size={16}/></button>}
        <AdditionalLogo id={provider.id}/>
        <div className="provider-picker-copy"><h3>{provider.name}</h3>{status && <span className="provider-picker-status" role="status">{status}</span>}{connected && <KeychainAccess connectionId={`external-${provider.id}`} name={provider.name} error={result?.error} onUnlocked={() => refresh(provider.id)}/>}</div>
        {!connected && settings.pendingCredentialRemovals?.includes(`external-${provider.id}`) && <button className="text-button" onClick={() => void finishCredentialRemoval(provider.id, true, update).catch(() => setError(m.connections.additional.removeFailed))}>{m.connections.finishRemoval}</button>}
        {connected && provider.state === 'ready' && provider.source === 'api' && <button className="provider-picker-manage" disabled={!isTauri() || removing !== null} aria-label={m.connections.additional.replaceKeyLabel(provider.name)} title={m.connections.additional.replaceKey} onClick={() => choose(provider.id)}><Icon name="settings" size={15}/></button>}
        <button className="provider-picker-toggle" aria-pressed={connected} aria-busy={removing === provider.id} disabled={!isTauri() || removing !== null} aria-label={(connected ? m.connections.disconnectProvider : m.connections.connectProvider)(provider.name)} title={removing === provider.id ? m.connections.disconnecting : (connected ? m.connections.disconnectProvider : m.connections.connectProvider)(provider.name)} onClick={() => connected ? void disconnect(provider.id) : choose(provider.id)}>{connected && <Icon name="check" size={15}/>}</button>
      </li>;
    })}</ul>{websiteOnly.length > 0 && <details className="license-details" open={term ? true : undefined}><summary>{m.connections.additional.otherSummary}</summary><p className="quick-info">{m.connections.additional.otherIntro}</p><ul className="provider-picker-list" aria-label={m.connections.additional.otherListLabel}>{websiteOnly.map(provider => <li className="provider-picker-row" key={provider.id}>
      <AdditionalLogo id={provider.id}/><div className="provider-picker-copy"><h3>{provider.name}</h3><span className="provider-picker-status">{m.connections.additional.trackingUnavailable}</span></div>
      <button className="provider-picker-dashboard" disabled={!isTauri()} aria-label={m.connections.additional.openDashboard(provider.name)} title={m.connections.additional.openDashboardTitle} onClick={() => void dashboard(provider.id)}><Icon name="external" size={16}/></button>
    </li>)}</ul></details>}</details>
    {!spec && error && <p role="alert" className="quick-info">{nativeText(error)}</p>}
    {spec && <Modal title={m.connections.connectProvider(spec.name)} dismissible={!busy} onClose={() => { if (!busy) { setSelected(null); setToken(''); } }}><p className="modal-intro">{nativeText(spec.description)}</p><p className="quick-info">{spec.source === 'local' ? m.connections.additional.localAccess : spec.source === 'cli' ? m.connections.additional.cliAccess(spec.name) : m.connections.additional.apiAccess(Array.from(new Set(spec.requests.map(request => new URL(request.url).host))).join(', '))}</p><form className="feature-form" onSubmit={event => void connect(event)}>
      <label>{m.connections.accountLabel}<input value={label} onChange={event => setLabel(event.target.value)} maxLength={60} disabled={busy}/></label>
      {spec.source === 'api' && <label>{nativeText(spec.credentialLabel)}<input type="password" value={token} onChange={event => setToken(event.target.value)} maxLength={16384} autoComplete="off" autoCapitalize="none" spellCheck={false} required disabled={busy}/></label>}
      {spec.credentialScope && <label>{nativeText(spec.credentialScope.label)}<input value={identifier} onChange={event => setIdentifier(event.target.value)} maxLength={128} autoComplete="off" autoCapitalize="none" spellCheck={false} required disabled={busy}/></label>}
      <label className="quick-check"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} disabled={busy}/>{m.connections.additional.acknowledge}</label>
      <p className="quick-info">{spec.source === 'local' ? m.connections.additional.localStorage : spec.source === 'cli' ? m.connections.additional.cliStorage : m.connections.additional.apiStorage}</p>
      {error && <p role="alert" className="quick-info">{nativeText(error)}</p>}
      <button className="button primary full-width" disabled={busy || spec.source === 'api' && !token.trim() || !!spec.credentialScope && !identifier.trim() || !acknowledged}>{busy ? m.connections.additional.checking : m.connections.connectProvider(spec.name)}</button>
    </form></Modal>}
  </section>;
}
