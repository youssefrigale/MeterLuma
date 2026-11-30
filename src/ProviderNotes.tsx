import { m } from './i18n';

export function UnofficialBadge() {
  return <span className="unofficial-badge" title={m.common.cursorUnofficial}>{m.common.unofficial}</span>;
}
export function UnofficialNote({ className = '' }: { className?: string }) {
  return <p className={`unofficial-note ${className}`}><UnofficialBadge/> {m.common.cursorUnofficial}</p>;
}
export function NotAffiliated({ className = '' }: { className?: string }) {
  return <p className={`not-affiliated ${className}`}>{m.common.notAffiliated}</p>;
}
