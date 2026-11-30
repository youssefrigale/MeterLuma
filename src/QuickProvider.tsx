import { ConnectionHealth } from './ConnectionHealth';
import type { ConnectionHealth as Health } from './useUsageSchedule';
import { connectionLabel } from './providerConnections';
import { dailySpend, money, type Metric, type Provider, type ProviderId, type Settings } from './model';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { useState } from 'react';
import { ClaudeExtraUsage } from './ClaudeExtraUsage';
import { Icon } from './icons';
import { UsageHistory } from './UsageHistory';
import { retryCountdown } from './providerState';
import { m, nativeText } from './i18n';
import { LOW_ALLOWANCE_REMAINING, countdown, formatDateTime, formatTime, neutralColors, planLabel, quotaPercent, resetText, short, visibleMetrics } from './format';
import { CodexSubscription } from './CodexSubscription';
import { dayValue } from './coverage';
import { UnofficialBadge, UnofficialNote } from './ProviderNotes';
import { PACE_DISPLAY_LIMIT, usageProjection } from './pacing';
import { OverviewCardHeading, type CardFold } from './OverviewCardHeading';

const websites = {
  claude: { status: 'https://status.claude.com/', usage: 'https://claude.ai/settings/usage' },
  codex: { status: 'https://status.openai.com/', usage: 'https://chatgpt.com/settings/usage?tab=overview' },
  cursor: { status: 'https://status.cursor.com/', usage: 'https://cursor.com/dashboard' },
};

export const colors = neutralColors;
const sampleModels = { claude: [['Opus', 62], ['Sonnet', 35], ['Haiku', 3]], codex: [['Codex', 78], ['Codex Mini', 22]], cursor: [['Auto', 72], ['Selected model', 28]] } as const;
export const thirtyDaySpend = (id: ProviderId) => [...dailySpend[id], ...dailySpend[id], ...dailySpend[id]].slice(-30).reduce((sum, value) => sum + value, 0);

const paceText = (projected: number) => m.provider.meter.usedByReset(projected > PACE_DISPLAY_LIMIT ? `>${PACE_DISPLAY_LIMIT}` : quotaPercent(projected));
// Codex history-only rows carry the 'Local history' plan; other plan names come from the provider.
const planText = (provider: Provider) => provider.plan === 'Local history' ? m.panel.plan.localHistory : nativeText(planLabel(provider));

export function QuotaMetric({ provider, metric, settings, now }: { provider: Pick<Provider, 'name' | 'cached'> & { id?: string }; metric: Metric; settings: Settings; now: number }) {
  const remaining = Math.max(0, 100 - Math.min(100, metric.usedPercent));
  const value = settings.remaining ? remaining : 100 - remaining;
  const projection = settings.pacing && !provider.cached ? usageProjection(metric, now) : undefined;
  const resetHint = metric.resetAt === null ? undefined : settings.resetStyle === 'absolute' ? countdown(metric.resetAt, now) : formatDateTime(metric.resetAt, settings.timeFormat);
  // Claude starts a window with its first request, so an unused window has no reset time yet (claude.ai says the same).
  const reset = provider.id === 'claude' && metric.resetAt === null && metric.usedPercent === 0 ? m.provider.meter.startsOnFirstUse : resetText(metric, now, settings);
  const label = nativeText(metric.label);
  const amount = (settings.remaining ? m.common.percentLeft : m.common.percentUsed)(quotaPercent(value));
  const description = m.provider.meter.description(amount, reset, resetHint, projection ? paceText(projection.projected) : undefined);
  return <div className="quick-metric">
    <div className="quick-metric-title"><h3 title={label}>{label}</h3><i role="img" className={remaining <= 10 ? 'critical' : remaining <= LOW_ALLOWANCE_REMAINING ? 'low' : ''} aria-label={remaining <= 10 ? m.provider.meter.critical : remaining <= LOW_ALLOWANCE_REMAINING ? m.provider.meter.low : m.provider.meter.available}/></div>
    <div className={`quick-meter${provider.cached ? ' is-cached' : ''}`} role="progressbar" aria-label={m.provider.meter.label(provider.name, label, settings.remaining, !!provider.cached)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={description} title={description}>
      <span style={{ width: `${value}%` }}/>
      {projection && <i className="quick-pace-marker" aria-hidden="true" style={{insetInlineStart:`${settings.remaining ? 100 - projection.elapsedPercent : projection.elapsedPercent}%`}}/>}
    </div>
    <div className="quick-metric-caption"><span>{amount}</span><span title={resetHint}>{reset}</span></div>
    {projection && <p className={`quick-pace ${projection.spare < 0 ? 'quick-pace-high' : ''}`} title={m.provider.meter.paceTitle(quotaPercent(projection.elapsedPercent))}>{m.provider.meter.atCurrentPace(paceText(projection.projected))}</p>}
  </div>;
}

function localSummary(provider: Provider) {
  const history = provider.history;
  if (!history?.available) return provider.historyLoading ? m.provider.local.reading : m.provider.local.empty;
  const today = dayValue(history, history.days.find(day => day.date === history.today));
  return today ? m.provider.local.tokensToday(short(today.totalTokens)) : m.provider.local.todayNotRecorded;
}

export function QuickProvider({ provider, settings, now, detailed = false, connectionError, reconnect, retry, health, busy = false, fold }: { provider: Provider; settings: Settings; now: number; detailed?: boolean; connectionError?: string; reconnect?: () => void; retry?: () => void; health?: Health; busy?: boolean; fold?: CardFold }) {
  const [linkError, setLinkError] = useState('');
  const needsSignIn = !connectionError || /sign.in|subscription|API.key|official.*CLI/i.test(connectionError);
  const limited = provider.quotaState === 'rate_limited';
  const timedOut = connectionError?.includes('lookup took too long');
  const metrics = visibleMetrics(provider, now);
  const coolingDown = limited && typeof provider.retryAt === 'number' && provider.retryAt > now;
  const reading = !!provider.quotaLoading;
  const signIn = !limited && needsSignIn;
  async function openWebsite(page: 'status' | 'usage') {
    if (!isTauri()) { window.open(websites[provider.id][page], '_blank', 'noopener,noreferrer'); return; }
    try { await invoke('open_provider_page', { providerId: provider.id, page }); }
    catch { setLinkError(m.provider.links.pageFailed); }
  }
  return <article className={`quick-provider ${detailed ? 'quick-detail' : fold?.collapsed ? 'is-collapsed' : ''}`}>
    {!detailed && <OverviewCardHeading title={provider.name} label={`${provider.name}${provider.accountLabel ? ` · ${connectionLabel(provider.accountLabel)}` : ''}`} secondary={<span title={[connectionLabel(provider.accountLabel), planText(provider)].filter(Boolean).join(' · ')}>{provider.accountLabel ? `${connectionLabel(provider.accountLabel)} · ` : ''}{planText(provider)}{provider.id === 'cursor' && <> <UnofficialBadge/></>}</span>} fold={fold}/>}
    {detailed && <div className="quick-provider-links"><button onClick={() => void openWebsite('status')}>{m.provider.links.status} <Icon name="external" size={12}/></button><button onClick={() => void openWebsite('usage')}>{m.provider.links.usageDashboard} <Icon name="external" size={12}/></button>{health && retry && <ConnectionHealth health={health} settings={settings} retry={retry} disabled={busy || coolingDown}/>}</div>}
    {detailed && provider.id === 'cursor' && <UnofficialNote className="quick-info"/>}
    {provider.historyOnly && detailed && <section className="quick-subscription-unknown" aria-label={m.provider.subscriptionStatus.label}><h2>{m.provider.subscriptionStatus.heading}</h2><p>{m.provider.subscriptionStatus.body}</p></section>}
    {provider.historyOnly && <p className="quick-info quick-local-note">{detailed ? m.common.claudeLocal : localSummary(provider)}</p>}
    {!provider.historyOnly && !metrics.length && !detailed && <p className="quick-info">{reading ? m.provider.limits.reading : provider.history?.available ? m.provider.limits.unavailableOpen : m.provider.limits.unavailable}</p>}
    {!provider.historyOnly && !metrics.length && detailed && <><div className="quick-metrics quick-metrics-unavailable" role="group" aria-label={reading ? m.provider.limits.readingLabel : m.provider.limits.unavailableLabel}>{(provider.id === 'cursor' ? ['Monthly'] : ['Session', 'Weekly']).map(label => <div className="quick-metric" key={label}><div className="quick-metric-title"><h3>{nativeText(label)}</h3><i className="unavailable" aria-hidden="true"/></div><div className="quick-meter"><span/></div><div className="quick-metric-caption"><span>{limited ? m.provider.limits.rateLimited : reading ? m.common.reading : m.common.unavailable}</span><span>{reading ? '' : m.provider.limits.resetUnavailable}</span></div></div>)}</div><div className="quick-reconnect" role="status"><span title={nativeText(connectionError)}>{limited ? coolingDown ? m.provider.limits.paused(retryCountdown(provider.retryAt!, now)) : m.provider.limits.rateLimitedRequests : reading ? m.provider.limits.reading : needsSignIn ? m.provider.limits.renewSignIn(provider.name) : timedOut ? m.provider.limits.tooLong : m.provider.limits.retryRefresh}</span>{!reading && <button disabled={coolingDown || !signIn && busy} onClick={signIn ? reconnect : retry}>{signIn ? m.provider.limits.connect : coolingDown ? m.provider.limits.waiting : m.common.retry}</button>}</div></>}
    {provider.cached && metrics.length > 0 && <div className="quick-reconnect quick-cache-notice" role="status"><span>{m.provider.limits.cachedNotice(formatTime(provider.fetchedAt!, settings.timeFormat), limited, coolingDown ? retryCountdown(provider.retryAt!, now) : undefined)}</span></div>}
    {metrics.length > 0 && <div className="quick-metrics">{(detailed ? metrics.slice(0, 2) : metrics).map(metric => <QuotaMetric key={metric.label} provider={provider} metric={metric} settings={settings} now={now}/>)}</div>}
    {provider.id === 'claude' && !settings.demo && <ClaudeExtraUsage provider={provider} now={now}/>}
    {detailed && metrics.length > 2 && <details className="quick-more-limits"><summary>{m.provider.limits.more(metrics.length - 2)}</summary>{metrics.slice(2).map(metric => <QuotaMetric key={metric.label} provider={provider} metric={metric} settings={settings} now={now}/>)}</details>}
    {!settings.demo && provider.id === 'claude' && !provider.cached && metrics.length > 0 && provider.fetchedAt != null && <p className="quick-detail-caption" title={formatDateTime(provider.fetchedAt, settings.timeFormat)}>{m.provider.limits.lastChecked(formatTime(provider.fetchedAt, settings.timeFormat))}</p>}
    {detailed && provider.id === 'codex' && !settings.demo && <CodexSubscription provider={provider} settings={settings}/>}
    {detailed && <>{settings.demo ? <><section className="quick-statistics" aria-label={m.provider.sample.spending(provider.name)}><dl>{[m.panel.costs.today, m.panel.costs.yesterday, m.common.lastDays(30)].map((label, index) => <div key={index}><dt>{label}</dt><dd>{money(index === 0 ? provider.spendToday! : index === 1 ? dailySpend[provider.id].at(-2)! : thirtyDaySpend(provider.id))}</dd></div>)}</dl></section><section className="quick-inline-trend"><h3>{m.provider.usageTrend}</h3><div className="quick-sparkbars" role="img" aria-label={m.provider.sample.trend(provider.name)}>{dailySpend[provider.id].map((value, index, values) => <i key={index} style={{ height: `${Math.max(5, value / Math.max(...values) * 100)}%` }}/>)}</div></section><section className="quick-models"><dl>{sampleModels[provider.id].map(([model, percentage]) => <div key={model}><dt>{model}</dt><dd>{percentage}%</dd></div>)}</dl><p className="quick-sample-note">{m.provider.sample.note}</p></section></> : provider.tokenOnly ? <p className="quick-info quick-history-note">{m.provider.tokenOnly}</p> : provider.history?.available ? <UsageHistory history={provider.history} providerId={provider.id} timeFormat={settings.timeFormat}/> : provider.id === 'cursor' ? <p className="quick-info quick-history-note">{m.provider.cursorHistory}</p> : <section className="quick-statistics"><dl>{[m.panel.costs.today, m.panel.costs.yesterday, m.common.lastDays(settings.historyDays)].map((label, index) => <div key={index}><dt>{label}</dt><dd>{m.common.unavailable}</dd></div>)}</dl><p className="quick-info">{provider.historyLoading ? m.provider.history.readingLocal : connectionError?.includes('history could not be read') ? m.provider.history.unreadable : m.provider.history.noActivity}</p></section>}
    </>}
    {linkError && <p role="status" className="quick-info">{linkError}</p>}
  </article>;
}
