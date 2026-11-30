import { ConnectionHealth } from '../ConnectionHealth';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { useState } from 'react';
import { KeychainAccess, keychainLocked } from '../KeychainAccess';
import type { Settings } from '../model';
import { formatTime } from '../format';
import { Icon } from '../icons';
import { QuotaMetric } from '../QuickProvider';
import { visibleAdditionalReadings, additionalProvider, type AdditionalAmount, type AdditionalResult } from './model';
import { OverviewCardHeading, type CardFold } from '../OverviewCardHeading';
import { m, nativeText } from '../i18n';
import { num } from '../i18n/runtime';

export function amountText(amount: AdditionalAmount) {
  const tiny = num(0.000001, { maximumFractionDigits: 6 });
  const numeric = Math.abs(amount.value) > 0 && Math.abs(amount.value) < 0.000001 ? amount.value > 0 ? `<${tiny}` : `>-${tiny}` : num(amount.value, { minimumFractionDigits: amount.currency ? 2 : 0, maximumFractionDigits: 6 });
  return `${amount.currency ? `${amount.currency} ` : ''}${numeric}${amount.unit ? ` ${amount.unit}` : ''}`;
}
export function AdditionalProvider({ result, settings, now, detailed = false, retry, fold }: { result: AdditionalResult; settings: Settings; now: number; detailed?: boolean; retry: () => void; fold?: CardFold }) {
  const [linkError, setLinkError] = useState('');
  const spec = additionalProvider(result.id)!; const snapshot = result.snapshot;
  const locked = keychainLocked(result.error);
  const { metrics, amounts } = snapshot ? visibleAdditionalReadings(snapshot, now) : { metrics: [], amounts: [] };
  async function dashboard() {
    if (!isTauri()) { window.open(spec.dashboard, '_blank', 'noopener,noreferrer'); return; }
    try { await invoke('open_provider_page', { providerId: spec.id, page: 'usage' }); } catch { setLinkError(m.provider.links.dashboardFailed); }
  }
  return <article className={`quick-provider ${detailed ? 'quick-detail' : fold?.collapsed ? 'is-collapsed' : ''}`} aria-label={m.provider.additional.usage(spec.name)}>
    {!detailed && <OverviewCardHeading title={result.label === spec.name ? spec.name : `${spec.name} · ${result.label}`} label={result.label === spec.name ? spec.name : `${spec.name} · ${result.label}`} secondary={snapshot?.plan && <span title={nativeText(snapshot.plan)}>{nativeText(snapshot.plan)}</span>} fold={fold}/>}
    {detailed && <div className="quick-provider-links"><button onClick={() => void dashboard()}>{m.provider.links.usageDashboard} <Icon name="external" size={12}/></button><ConnectionHealth health={result} settings={settings} retry={retry} disabled={!!result.loading || (result.retryAt ?? 0) > now}/></div>}
    {result.loading && !snapshot && <p className="quick-info" role="status">{m.provider.additional.reading(spec.name)}</p>}
    {snapshot?.cached && <p className="quick-info" role="status">{metrics.length || amounts.length ? m.provider.additional.cached(formatTime(snapshot.fetchedAt, settings.timeFormat)) : m.provider.additional.expired}</p>}
    {metrics.map(metric => <QuotaMetric key={metric.label} provider={{ name: spec.name, cached: snapshot?.cached }} metric={metric} settings={settings} now={now}/>)}
    {amounts.length > 0 && <section className="quick-statistics" aria-label={m.provider.additional.amounts(spec.name)}><dl>{amounts.map((amount, index) => <div key={`${amount.label}-${amount.currency}-${index}`}><dt>{nativeText(amount.label)}</dt><dd title={`${amount.value} ${amount.currency ?? amount.unit}`}>{amountText(amount)}</dd></div>)}</dl></section>}
    {snapshot?.notice && <p className="quick-info" role="status">{nativeText(snapshot.notice)}</p>}
    {result.error && <div className="quick-reconnect" role="status"><span>{locked ? m.provider.additional.keychain : nativeText(result.error)}</span>{locked ? <KeychainAccess connectionId={`external-${result.id}`} name={spec.name} error={result.error} onUnlocked={retry} label={m.provider.additional.unlock}/> : <button disabled={result.loading || !!result.retryAt && result.retryAt > now} onClick={retry}>{m.common.retry}</button>}</div>}
    {detailed && snapshot && <p className="quick-info">{m.provider.additional.reported(spec.name, formatTime(snapshot.fetchedAt, settings.timeFormat))}</p>}
    {linkError && <p className="quick-info" role="status">{linkError}</p>}
  </article>;
}
