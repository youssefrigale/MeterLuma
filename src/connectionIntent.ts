import { additionalProvider } from './additional/model';
import type { ProviderId, Settings } from './model';

// The old selection remains in settings until the native vault confirms this generation.
export interface PendingCredentialWrite { id: string; generation: string; label?: string }

export function readCredentialWrites(value: unknown): PendingCredentialWrite[] {
  if (!Array.isArray(value)) return [];
  const result: PendingCredentialWrite[] = [];
  for (const row of value) {
    if (!row || typeof row.id !== 'string' || typeof row.generation !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.generation) || result.some(item => item.id === row.id)) continue;
    if (row.id === 'codex' || row.id === 'cursor') result.push({ id: row.id, generation: row.generation });
    else if (row.id.startsWith('external-') && additionalProvider(row.id.slice(9))?.source === 'api' && typeof row.label === 'string' && row.label.trim() && row.label.length <= 60 && !/[\x00-\x1f\x7f]/.test(row.label)) {
      result.push({ id: row.id, generation: row.generation, label: row.label.trim() });
    }
  }
  return result;
}

export function resolveCredentialWrite(current: Settings, intent: PendingCredentialWrite, committed: boolean): Partial<Settings> {
  if (!current.pendingCredentialWrites?.some(row => row.id === intent.id && row.generation === intent.generation)) return {};
  const pendingCredentialWrites = current.pendingCredentialWrites.filter(row => row.id !== intent.id);
  if (!committed) return { pendingCredentialWrites };
  const base = { pendingCredentialWrites, pendingCredentialRemovals: current.pendingCredentialRemovals?.filter(id => id !== intent.id), demo: false };
  if (intent.id.startsWith('external-')) {
    const id = intent.id.slice(9);
    return { ...base, additionalConnections: [...(current.additionalConnections ?? []).filter(row => row.id !== id), { id, label: intent.label!, consentVersion: 1, enabled: true }] };
  }
  const id = intent.id as ProviderId;
  return { ...base, liveProviders: [...new Set([...current.liveProviders, id])], tokenProviders: [...new Set([...(current.tokenProviders ?? []), id])], enabled: [...new Set([...current.enabled, id])] };
}
