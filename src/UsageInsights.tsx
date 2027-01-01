import { invoke, isTauri } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { Icon } from './icons';
import { m } from './i18n';
import { quotaPercent } from './format';
import type { Metric } from './model';
import { dailyBudget, usageCards, type InsightSource, type UsageCard } from './usageBudget';
import { cardDescription, renderUsageCard } from './drawUsageCard';
import './usageInsights.css';

async function saveCard(image: string) {
  if (isTauri()) return invoke<boolean>('save_usage_export', { format: 'png', content: image.split(',')[1] });
  const link = document.createElement('a');
  link.href = image;
  link.download = 'MeterLuma.png';
  link.click();
  return true;
}

function CardPreview({ card }: { card: UsageCard }) {
  const labels = m.provider.insights;
  const [image, setImage] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  useEffect(() => {
    let active = true;
    renderUsageCard(card).then(url => { if (active) setImage(url); }, () => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [card]);

  async function save() {
    setStatus('saving');
    try {
      setStatus(await saveCard(image) ? 'saved' : 'idle');
    } catch {
      setStatus('error');
    }
  }

  return <>
    {image && <img className="usage-card-preview" src={image} alt={cardDescription(card)}/>}
    <p className="usage-card-note">{labels.privacy}</p>
    <button className="usage-card-save" disabled={!image || status === 'saving'} onClick={save}>
      <Icon name={status === 'saved' ? 'check' : 'download'} size={16}/>
      <span aria-live="polite">{status === 'saved' ? labels.saved : labels.save}</span>
    </button>
    {status === 'error' && <p className="usage-card-note" role="alert">{labels.error}</p>}
  </>;
}

function ShareDialog({ cards, close }: { cards: UsageCard[]; close: () => void }) {
  const [selected, setSelected] = useState(cards[0]);
  const labels = m.provider.insights;
  return <Modal title={labels.share} onClose={close}>
    {cards.length > 1 && <div className="usage-card-switch">
      {cards.map(card => <button key={card.kind} aria-pressed={card === selected} onClick={() => setSelected(card)}>
        {card.kind === 'limit' ? labels.limit : labels.tokens}
      </button>)}
    </div>}
    <CardPreview key={selected.kind} card={selected}/>
  </Modal>;
}

export function UsageInsights({ provider, primary, now, demo }: { provider: InsightSource; primary?: Metric; now: number; demo: boolean }) {
  // Freeze the preview on open so an automatic refresh never changes the file under review.
  const [snapshot, setSnapshot] = useState<UsageCard[]>();
  const [expanded, setExpanded] = useState(false);
  const budget = primary && !provider.cached && !provider.historyOnly ? dailyBudget(primary, now) : undefined;
  const cards = demo ? [] : usageCards(provider, primary, now);
  const labels = m.provider.insights;
  if (budget === undefined && !cards.length && !snapshot) return null;
  return <section className="usage-insights">
    <div className="usage-insights-row">
      {budget !== undefined && <button className="usage-budget" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <span>{labels.today}</span>
        <strong dir="ltr">{m.provider.history.share(quotaPercent(budget))}</strong>
        <Icon name="info" size={14}/>
      </button>}
      {cards.length > 0 && <button className="usage-share" onClick={() => setSnapshot(cards)}>
        <Icon name="share" size={15}/>{labels.share}
      </button>}
    </div>
    {budget !== undefined && expanded && <p className="usage-explanation">{labels.detail}</p>}
    {snapshot && <ShareDialog cards={snapshot} close={() => setSnapshot(undefined)}/>}
  </section>;
}
