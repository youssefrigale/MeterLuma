import type { ProviderId, Settings } from './model';
import { m } from './i18n';

// Unnamed connections carry these English labels. They stay English here because this list decides when usage
// is read again (a language change must not refresh every provider); display them through connectionLabel().
const TOKEN_LABEL = 'Account token';
const DEFAULT_LABEL = 'Default profile';
export function connectionLabel(label: string): string;
export function connectionLabel(label: string | undefined): string | undefined;
export function connectionLabel(label: string | undefined) {
  return label === TOKEN_LABEL ? m.connections.accountTokenLabel : label === DEFAULT_LABEL ? m.panel.defaultProfile : label;
}

export interface ProviderConnection { id: ProviderId; key: string; directory: string | null; label?: string; tokenMode: boolean }

export function providerConnections(settings: Settings): ProviderConnection[] {
  const tokens = settings.tokenProviders ?? [];
  const canRead = (id: ProviderId) => settings.enabled.includes(id) && !settings.pendingCredentialRemovals?.includes(id) && !settings.pendingCredentialWrites?.some(row => row.id === id);
  return [
    ...settings.liveProviders.filter(canRead).map(id => ({ id, key: tokens.includes(id) ? `token-${id}` : id, directory: null, tokenMode: tokens.includes(id), label: tokens.includes(id) ? TOKEN_LABEL : settings.profiles.some(row => row.providerId === id) ? DEFAULT_LABEL : undefined })),
    ...settings.profiles.filter(row => !row.paused && canRead(row.providerId) && !tokens.includes(row.providerId)).map(row => ({ id: row.providerId, key: row.key, directory: row.directory, label: row.label, tokenMode: false })),
  ];
}
