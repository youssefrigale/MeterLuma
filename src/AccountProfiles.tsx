import { changeConnection } from './connectionChange';
import { AppSelect } from './AppSelect';
import { useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import type { AccountProfile, ProviderId, Settings, SettingsUpdate } from './model';
import { providerNames } from './format';
import { m, nativeText } from './i18n';

export function AccountProfiles({ settings, update }: { settings: Settings; update: (value: SettingsUpdate) => boolean }) {
  const [providerId, setProviderId] = useState<ProviderId>('codex');
  const [label, setLabel] = useState('');
  const [directory, setDirectory] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function activate(profile: AccountProfile) {
    setSaving(true); setError('');
    try {
      await invoke('validate_profile', { providerId: profile.providerId, directory: profile.directory });
      const patch = (current: Settings) => {
        if (!current.profiles.some(row => row.key === profile.key)) throw m.connections.profiles.failed;
        const id = profile.providerId;
        return { tokenProviders: current.tokenProviders?.filter(value => value !== id), liveProviders: current.liveProviders.filter(value => value !== id),
          ignoredLocalProviders: [...new Set([...(current.ignoredLocalProviders ?? []), id])], enabled: [...new Set([...current.enabled, id])],
          profiles: current.profiles.map(row => row.providerId === id ? { ...row, paused: row.key !== profile.key } : row), demo: false };
      };
      if (settings.tokenProviders?.includes(profile.providerId)) await changeConnection('forget_account_token', { providerId: profile.providerId }, update, patch);
      else if (!update(current => ({ profiles: current.profiles.map(row => row.key === profile.key ? { ...row, paused: false } : row), enabled: [...new Set([...current.enabled, profile.providerId])], demo: false }))) throw m.panel.messages.settingsNotSaved;
    } catch (reason) { setError(typeof reason === 'string' ? reason : m.connections.profiles.failed); }
    finally { setSaving(false); }
  }
  return <section className="panel feature-panel profile-accounts"><details><summary>{m.connections.profiles.summary}{settings.profiles.length > 0 && <span>{m.connections.profiles.added(settings.profiles.length)}</span>}</summary><p>{m.connections.profiles.intro}</p>
    <p>{m.connections.profiles.folders}</p>
    <form className="feature-form" onSubmit={async event => {
      event.preventDefault(); setError('');
      if (!isTauri()) { setError(m.connections.profiles.desktopOnly); return; }
      if (settings.profiles.length >= 12) return;
      setSaving(true);
      try {
        const canonical = await invoke<string>('validate_profile', { providerId, directory });
        const profile = { key: crypto.randomUUID(), providerId, label: label.trim(), directory: canonical };
        const patch = (current: Settings) => {
          if (current.profiles.length >= 12) throw m.connections.profiles.failed;
          if (current.profiles.some(row => row.providerId === providerId && row.directory === canonical)) throw m.connections.profiles.duplicate;
          if (current.tokenProviders?.includes(providerId)) return { profiles: [...current.profiles, { ...profile, paused: true }] };
          return { profiles: [...current.profiles, profile], demo: false, enabled: [...new Set([...current.enabled, providerId])] };
        };
        if (!update(patch)) throw m.panel.messages.settingsNotSaved;
        setLabel(''); setDirectory('');
      } catch (reason) { setError(typeof reason === 'string' ? reason : m.connections.profiles.failed); }
      finally { setSaving(false); }
    }}>
      <label>{m.connections.profiles.provider}<AppSelect aria-label={m.connections.profiles.provider} value={providerId} onValueChange={value => setProviderId(value as ProviderId)}><option value="codex">Codex</option><option value="claude">Claude</option><option value="cursor">Cursor</option></AppSelect></label>
      <label>{m.connections.accountLabel}<input maxLength={60} required value={label} onChange={event => setLabel(event.target.value)} placeholder={m.connections.profiles.labelPlaceholder}/></label>
      <label className="profile-directory">{m.connections.profiles.directory}<input maxLength={1024} required value={directory} onChange={event => setDirectory(event.target.value)} placeholder={m.connections.profiles.directoryPlaceholder} autoComplete="off" spellCheck={false}/></label>
      <button className="button" disabled={saving || settings.profiles.length >= 12 || !label.trim()}>{saving ? m.connections.profiles.checking : m.connections.profiles.add}</button>
    </form>
    {error && <p role="status">{nativeText(error)}</p>}
    <ul className="feature-rows">{settings.profiles.map(profile => <li key={profile.key}><span>{profile.label} · {providerNames[profile.providerId]}{profile.paused ? m.connections.profiles.paused : settings.tokenProviders?.includes(profile.providerId) ? m.connections.profiles.pausedForToken : ''}</span>{(profile.paused || settings.tokenProviders?.includes(profile.providerId)) && <button className="text-button" disabled={saving} onClick={() => void activate(profile)}>{settings.tokenProviders?.includes(profile.providerId) ? m.connections.switchToProfile : m.connections.activateProfile}</button>}<button className="text-button" aria-label={m.connections.profiles.removeLabel(profile.label)} onClick={() => update({ profiles: settings.profiles.filter(row => row.key !== profile.key) })}>{m.connections.profiles.remove}</button></li>)}</ul>
  </details></section>;
}
