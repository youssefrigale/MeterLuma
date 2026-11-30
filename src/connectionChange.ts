import { Channel, invoke } from '@tauri-apps/api/core';
import { resolveCredentialWrite, type PendingCredentialWrite } from './connectionIntent';
import { m } from './i18n';
import { additionalProvider } from './additional/model';
import type { Settings, SettingsUpdate } from './model';

type Update = (value: SettingsUpdate) => boolean;
type Patch = (current: Settings) => Partial<Settings>;
const active = new Set<string>();

// Undo only the entries changed by this operation. Other connections, including
// changes received from another panel while the key store was open, keep their values.
function undoPatch(current: Settings, before: Settings, after: Partial<Settings>): Partial<Settings> {
  const result: Partial<Settings> = {};
  for (const key of Object.keys(after) as (keyof Settings)[]) {
    const oldValue = before[key], newValue = after[key], live = current[key];
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    if (same(live, newValue)) Object.assign(result, { [key]: oldValue });
    else if (Array.isArray(newValue) && Array.isArray(live)) {
      const previous: unknown[] = Array.isArray(oldValue) ? oldValue : [];
      const added = newValue.filter(value => !previous.some(old => same(old, value)));
      const removed = previous.filter(old => !newValue.some(value => same(old, value)));
      const kept: unknown[] = live.filter(value => !added.some(added => same(added, value)));
      for (const value of removed) {
        if (!kept.some(item => same(item, value))) kept.push(value);
      }
      Object.assign(result, { [key]: kept });
    }
  }
  return result;
}

export async function changeConnection(
  command: 'connect_account_token' | 'forget_account_token' | 'connect_additional_provider' | 'forget_additional_provider',
  args: { providerId: string; token?: string; accountId?: string | null },
  update: Update, patch: Patch, options: { label?: string; cleanupOnly?: boolean; discardGeneration?: string; validate?: (snapshot: unknown) => void } = {},
) {
  const id = command.includes('additional') ? `external-${args.providerId}` : args.providerId;
  if (active.has(id)) throw m.connections.token.checking;
  active.add(id);
  const removing = command === 'forget_account_token' || command === 'forget_additional_provider' && additionalProvider(args.providerId)?.source === 'api';
  const writing = command === 'connect_account_token' || command === 'connect_additional_provider' && additionalProvider(args.providerId)?.source === 'api';
  const intent = writing ? { id, generation: crypto.randomUUID(), label: options.label } : undefined;
  let vaultCommitted = false;
  let before: Settings | undefined;
  let after: Partial<Settings> = {};
  let written = false, open = true;
  let saveError: unknown;
  try {
    const ready = new Channel<{ id: number; snapshot: unknown }>(({ id: request, snapshot }) => {
      if (!open) return;
      try {
        options.validate?.(snapshot);
        written = update(current => {
          const pending = current.pendingCredentialRemovals ?? [];
          const interrupted = current.pendingCredentialWrites?.find(row => row.id === id);
          if (interrupted?.generation !== options.discardGeneration) throw m.connections.resumeConnection;
          if (options.cleanupOnly && !pending.includes(id)) throw m.panel.messages.settingsNotSaved;
          before = current;
          if (intent) {
            after = { pendingCredentialWrites: [...(current.pendingCredentialWrites ?? []), intent] };
            return after;
          }
          after = { ...patch(current), ...(interrupted ? { pendingCredentialWrites: current.pendingCredentialWrites?.filter(row => row.id !== id) } : {}), pendingCredentialRemovals: removing ? [...new Set([...pending, id])] : pending.filter(item => item !== id) };
          return after;
        });
        if (!written) saveError = m.panel.messages.settingsNotSaved;
      } catch (error) { saveError = error; }
      void invoke('finish_connection_change', { id: request, saved: written }).catch(() => { saveError = m.panel.messages.settingsNotSaved; });
    });
    const result = await invoke(command, { ...args, ready, generation: intent?.generation });
    vaultCommitted = true;
    if (intent && !update(current => resolveCredentialWrite(current, intent, true))) throw m.panel.messages.settingsNotSaved;
    if (removing) update(current => ({ pendingCredentialRemovals: current.pendingCredentialRemovals?.filter(item => item !== id) }));
    return result;
  } catch (error) {
    if (!vaultCommitted && written && intent) {
      // A lost IPC reply cannot tell us which credential the vault contains.
      // Keep the intent when the vault cannot answer so recovery can retry.
      const committed = await verifiedGeneration(intent);
      if (!update(current => resolveCredentialWrite(current, intent, committed))) throw m.panel.messages.settingsNotSaved;
      if (committed) return;
    } else if (!vaultCommitted && written && before) {
      const old = before;
      if (!update(current => undoPatch(current, old, after))) throw m.panel.messages.settingsNotSaved;
    }
    const message = typeof error === 'object' && error && 'message' in error ? error.message : error;
    if (saveError || message === 'connection_settings_unavailable') throw saveError ?? m.panel.messages.settingsNotSaved;
    throw error;
  } finally { open = false; active.delete(id); }
}

export const finishCredentialRemoval = (id: string, additional: boolean, update: Update) =>
  changeConnection(additional ? 'forget_additional_provider' : 'forget_account_token', { providerId: id }, update, () => ({}), { cleanupOnly: true });

export async function recoverCredentialWrite(intent: PendingCredentialWrite, update: Update) {
  if (active.has(intent.id)) return;
  const committed = await verifiedGeneration(intent);
  if (!update(current => resolveCredentialWrite(current, intent, committed))) throw m.panel.messages.settingsNotSaved;
}

async function verifiedGeneration(intent: PendingCredentialWrite) {
  const matches = await invoke<unknown>('saved_connection_matches', { connectionId: intent.id, generation: intent.generation });
  if (typeof matches !== 'boolean') throw m.connections.resumeConnection;
  return matches;
}


export async function discardInterruptedCredential(intent: PendingCredentialWrite, update: Update) {
  if (intent.id.startsWith('external-')) {
    const id = intent.id.slice(9);
    return changeConnection('forget_additional_provider', { providerId: id }, update, current => ({ additionalConnections: current.additionalConnections?.filter(row => row.id !== id) }), { discardGeneration: intent.generation });
  }
  const id = intent.id as 'codex' | 'cursor';
  return changeConnection('forget_account_token', { providerId: id }, update, current => ({
    liveProviders: current.liveProviders.filter(provider => provider !== id), tokenProviders: [...new Set([...(current.tokenProviders ?? []), id])],
    ignoredLocalProviders: [...new Set([...(current.ignoredLocalProviders ?? []), id])],
  }), { discardGeneration: intent.generation });
}
