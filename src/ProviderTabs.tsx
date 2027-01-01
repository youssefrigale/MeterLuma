import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatDateTime } from './format';
import { m } from './i18n';
import type { Settings } from './model';

type TabProps = {
  name: string;
  children: ReactNode;
  models?: ReactNode;
  recap?: ReactNode;
  plan: ReactNode;
};

export function ProviderTabs({ name, children, models, recap, plan }: TabProps) {
  const id = useId();
  const [selectedTab, select] = useState('activity');
  const tabs = [
    { key: 'activity', label: m.provider.dial.activity, content: children },
    ...(models ? [{ key: 'models', label: m.provider.dial.models, content: models }] : []),
    ...(recap ? [{ key: 'recap', label: m.provider.recap.tab, content: recap }] : []),
    { key: 'plan', label: m.provider.codex.plan, content: plan },
  ];
  const selected = Math.max(0, tabs.findIndex(tab => tab.key === selectedTab));
  const count = tabs.length;
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const direction = document.dir === 'rtl' ? -1 : 1;
    const next: Record<string, number> = {
      Home: 0, End: count - 1, ArrowLeft: (selected - direction + count) % count, ArrowRight: (selected + direction) % count,
    };
    const index = next[event.key];
    if (typeof index !== 'number') return;
    event.preventDefault();
    select(tabs[index].key);
    event.currentTarget.querySelectorAll('button')[index].focus();
  }
  return <section className="provider-tabs">
    <div className="quick-tabs" role="tablist" aria-label={name} onKeyDown={navigate}>
      {tabs.map(({ label }, index) => <button key={tabs[index].key} role="tab" id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`}
        aria-selected={index === selected} tabIndex={index === selected ? 0 : -1} onClick={() => select(tabs[index].key)}>{label}</button>)}
    </div>
    {tabs.map(({ content }, index) => <div key={tabs[index].key} role="tabpanel" id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`} hidden={index !== selected} tabIndex={0}>
      {index === selected && content}
    </div>)}
  </section>;
}

type PlanProps = {
  plan?: string | null;
  connection: string;
  cached?: boolean;
  fetchedAt?: number;
  timeFormat: Settings['timeFormat'];
};

export function ProviderPlan({ plan, connection, cached, fetchedAt, timeFormat }: PlanProps) {
  const labels = m.provider.codex;
  return <dl className="provider-plan">
    <div><dt>{labels.plan}</dt><dd>{plan || m.common.unavailable}</dd></div>
    <div><dt>{labels.connection}</dt><dd><bdi>{connection}</bdi></dd></div>
    {fetchedAt != null && <div><dt>{cached ? labels.cachedAt : labels.updated}</dt><dd>{formatDateTime(fetchedAt, timeFormat)}</dd></div>}
  </dl>;
}
