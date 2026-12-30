import type { ReactNode } from 'react';
import { Icon } from './icons';
import { m } from './i18n';

export interface CardFold { open: () => void; collapsed: boolean; toggle: () => void }

export function OverviewCardHeading({ title, label, logo, secondary, fold }: { logo: ReactNode; title: string; label: string; secondary?: ReactNode; fold?: CardFold }) {
  return <div className="quick-provider-heading">
    {fold && <button className="overview-logo" aria-label={m.panel.providerDetails(label)} title={m.panel.providerDetails(label)} onClick={fold.open}>{logo}</button>}
    <h2 aria-label={title}>{fold ? <button className="quick-provider-toggle" aria-label={m.provider.card.toggle(label, fold.collapsed)} aria-expanded={!fold.collapsed} onClick={fold.toggle} title={fold.collapsed ? m.provider.card.showFull : m.provider.card.compactRows}><Icon name="chevron" size={14}/><span title={title}>{title}</span></button> : title}</h2>{secondary}</div>;
}
