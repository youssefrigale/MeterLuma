import { useEffect, useRef, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { additionalProvider } from './additional/model';
import { discardInterruptedCredential, recoverCredentialWrite } from './connectionChange';
import type { PendingCredentialWrite } from './connectionIntent';
import { hasProviderConsent } from './legal';
import { KeychainAccess } from './KeychainAccess';
import { providerNames } from './format';
import { m, nativeText } from './i18n';
import type { ProviderId, Settings, SettingsUpdate } from './model';

export function CredentialRecovery({ settings, update, visible }: { settings: Settings; update: (change: SettingsUpdate) => boolean; visible: boolean }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const latest = useRef(update);
  latest.current = update;
  const intents = isTauri() && !settings.demo && hasProviderConsent(settings) ? settings.pendingCredentialWrites ?? [] : [];
  const pending = JSON.stringify(intents);
  async function recover(intent: PendingCredentialWrite) {
    try { await recoverCredentialWrite(intent, value => latest.current(value)); }
    catch (reason) { setErrors(values => ({ ...values, [intent.generation]: typeof reason === 'string' ? reason : m.connections.resumeConnection })); }
  }
  useEffect(() => {
    for (const intent of JSON.parse(pending) as PendingCredentialWrite[]) void recover(intent);
  }, [pending]);
  if (!visible) return null;
  return <>{intents.map(intent => {
    const name = intent.id.startsWith('external-') ? additionalProvider(intent.id.slice(9))?.name : providerNames[intent.id as ProviderId];
    const error = errors[intent.generation];
    return <div className="quick-info" key={intent.generation} role="group" aria-label={name ?? intent.id}>
      <span>{name} · {m.connections.verifyingConnection}</span>
      {error && <p role="status">{nativeText(error)}</p>}
      <button className="text-button" onClick={() => void recover(intent)}>{m.connections.resumeConnection}</button>
      {error && <button className="text-button" onClick={() => void discardInterruptedCredential(intent, update).catch(() => setErrors(values => ({ ...values, [intent.generation]: m.connections.core.removeTokenFailed })))}>{m.connections.disconnectProvider(name ?? intent.id)}</button>}
      <KeychainAccess connectionId={intent.id} name={name ?? intent.id} error={error} onUnlocked={() => void recover(intent)}/>
    </div>;
  })}</>;
}
