import { useState } from 'react';
import type { ProviderId } from './model';
import { providerNames } from './format';
import { m, nativeText } from './i18n';

export function TokenConnection({ providerId, connect, onBusy }: { providerId: Exclude<ProviderId, 'claude'>; connect: (token: string, accountId: string | null) => Promise<void>; onBusy: (busy: boolean) => void }) {
  const [token, setToken] = useState('');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <form className="feature-form token-connection" onSubmit={async event => {
    event.preventDefault();
    if (busy || !token.trim()) return;
    const submitted = token;
    setToken(''); setError(''); setBusy(true); onBusy(true);
    try {
      await connect(submitted, accountId.trim() || null);
    } catch (reason) {
      const message = typeof reason === 'string' ? reason : typeof reason === 'object' && reason && 'message' in reason && typeof reason.message === 'string' ? reason.message : m.connections.token.failed;
      setError(message);
    } finally { setBusy(false); onBusy(false); }
  }}>
    <p className="quick-info">{m.connections.token.intro(providerNames[providerId])}</p>
    <label className="profile-directory">{m.connections.token.accessToken}<input type="password" value={token} onChange={event => setToken(event.target.value)} required maxLength={16384} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy}/></label>
    {providerId === 'codex' && <label className="profile-directory">{m.connections.token.accountId}<input value={accountId} onChange={event => setAccountId(event.target.value)} maxLength={256} autoComplete="off" spellCheck={false} placeholder={m.connections.token.accountIdPlaceholder} disabled={busy}/></label>}
    <p className="quick-info">{providerId === 'codex' ? m.connections.token.codexNote : m.connections.token.cursorNote} {m.connections.token.unsupported}</p>
    <p className="quick-info">{m.connections.token.storage}</p>
    {error && <p role="alert" className="quick-info">{nativeText(error)}</p>}
    <button className="button primary full-width" disabled={busy || !token.trim()}>{busy ? m.connections.token.checking : m.connections.token.submit}</button>
  </form>;
}
