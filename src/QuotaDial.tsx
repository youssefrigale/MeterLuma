import type { ReactNode } from 'react';
import { m } from './i18n';
import { Icon } from './icons';
import { quotaPercent } from './format';

const sweep = 276;
const ticks = Array.from({ length: 47 }, (_, i) =>
  <path key={i} d={i % 5 === 0 ? 'M90 23v6' : 'M90 23v3'} transform={`rotate(${222 + i * 6} 90 90)`} opacity={i % 5 === 0 ? 0.8 : 0.35}/>);

type DialProps = {
  warning: ReactNode;
  value: number;
  label: string;
  remaining: boolean;
  description: string;
  name: string;
  reset: string;
  resetHint?: string;
  toggle: () => void;
  cached?: boolean;
  pace?: number;
};

export function QuotaDial({ warning, value, label, remaining, name, description, reset, resetHint, toggle, cached, pace }: DialProps) {
  const percent = m.provider.history.share(quotaPercent(value));
  return <div className={`quota-dial${cached ? ' is-cached' : ''}`}>
    <div className="dial-gauge" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={description}>
      <svg viewBox="0 0 180 180" aria-hidden="true">
        <g transform="rotate(132 90 90)" fill="none" strokeWidth="10" strokeLinecap="round">
          <circle cx="90" cy="90" r="78" pathLength="360" strokeDasharray={`${sweep} 360`} stroke="var(--panel-track)"/>
          {value > 0 && <circle className="dial-arc" cx="90" cy="90" r="78" pathLength="360" strokeDasharray={`${sweep * value / 100} 360`}/>}
        </g>
        <g stroke="currentColor">{ticks}</g>
        {pace !== undefined && <path d="M90 5v14" transform={`rotate(${222 + sweep * pace / 100} 90 90)`} stroke="var(--panel-text)" strokeWidth="2"/>}
      </svg>
      <div className="dial-number"><strong className={percent.length > 4 ? 'long' : undefined} dir="ltr">{percent}</strong>
        <span>{remaining ? m.settings.usageMode.left : m.settings.usageMode.used}</span>
      </div>
    </div>
    <button className="dial-toggle" aria-label={m.provider.dial.toggle} title={m.provider.dial.toggle} onClick={toggle}/>
    <h3 className="quick-metric-title">{label}{warning}</h3>
    <div className="dial-reset" title={resetHint}><Icon name="clock" size={15}/><span>{reset}</span></div>
  </div>;
}
