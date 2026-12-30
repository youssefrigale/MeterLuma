import type { ProviderId, Settings, UsageDay, UsageHistory as History } from './model';
import { money } from './model';
import { formatDay, formatTime, short } from './format';
import { m, nativeText } from './i18n';
import { num, sentences } from './i18n/runtime';
import { coverage, dayCost, dayValue } from './coverage';

export function UnpricedModels({ models, account }: { models: [string, number][]; account?: string }) {
  if (!models.length) return null;
  return <details className="quick-data-note quick-unpriced-models"><summary>{m.provider.history.unpricedModels}{account && ` · ${account}`}</summary>
    <ul>{models.map(([name, tokens]) => <li key={name}><bdi>{name === 'Unknown model' ? nativeText(name) : name}</bdi> · {m.provider.history.tokens(num(tokens))}</li>)}</ul>
  </details>;
}

export function UsageHistory({ history, providerId, view, timeFormat = 'auto' }: { history: History; providerId?: ProviderId; view: 'activity' | 'models'; timeFormat?: Settings['timeFormat'] }) {
  const period = history.periodDays ?? history.days.length;
  const range = coverage(history);
  const unrecorded = history.days.length - range.recorded.length;
  const sum = (days: UsageDay[]) => days.reduce((total, day) => total + day.totalTokens, 0);
  const bucketSize = history.days.length > 90 ? 7 : 1;
  const buckets = Array.from({ length: Math.ceil(history.days.length / bucketSize) }, (_, index) => {
    const days = history.days.slice(index * bucketSize, (index + 1) * bucketSize);
    const recorded = days.filter(day => range.isRecorded(day.date));
    return { label: days.length > 1 ? `${days[0].date} – ${days.at(-1)!.date}` : days[0].date, size: days.length, recorded: recorded.length, total: sum(recorded) };
  });
  const max = Math.max(1, ...buckets.map(bucket => bucket.total));
  const bars = buckets.map(bucket => bucket.recorded ? <i key={bucket.label} title={m.provider.history.bar(bucket.label, bucket.total, bucket.recorded, bucket.size)} style={{ height: `${bucket.total / max * 100}%` }}/> : <i key={bucket.label} className="unrecorded" title={m.provider.history.barNotRecorded(bucket.label)}/>);
  const chartLabel = range.start === null ? m.provider.history.chartEmpty(period) : range.shorter ? m.provider.history.chartSince(formatDay(range.start), range.total, unrecorded) : m.provider.history.chartOver(period, range.total);
  const today = dayValue(history, history.days.find(day => day.date === history.today));
  const yesterday = dayValue(history, history.days.at(-2));
  const tokens = (day: UsageDay | null | undefined) => day === undefined ? m.common.unavailable : day === null ? m.provider.history.notRecorded : m.provider.history.tokens(short(day.totalTokens));
  const withCost = (text: string, cost: number | null | undefined) => range.priced && typeof cost === 'number' ? m.provider.history.withCost(money(cost), text) : text;
  const dayText = (day: UsageDay | null | undefined) => withCost(tokens(day), day ? dayCost(day) : undefined);
  const rows: [string, string, string | undefined][] = [
    [m.panel.costs.today, dayText(today), today ? m.provider.history.recordedTokens(today.totalTokens) : undefined],
    [m.panel.costs.yesterday, dayText(yesterday), yesterday ? m.provider.history.recordedTokens(yesterday.totalTokens) : undefined],
    [range.label, range.start === null ? m.provider.history.noRecords : withCost(m.provider.history.tokens(short(range.total)), range.cost), range.start === null ? undefined : range.priced && range.cost !== undefined ? m.provider.history.recordedTokensValue(range.total, money(range.cost)) : m.provider.history.recordedTokens(range.total)],
  ];
  const unpriced = range.unpriced > 0 ? m.provider.history.excludesUnpriced(range.unpriced) : '';
  const scanned = m.provider.history.scanned(formatTime(history.scannedAt, timeFormat));
  const percentage = (value: number) => m.provider.history.share(range.total > 0 && value / range.total * 100 < 0.1 ? `<${num(0.1)}` : num(range.total > 0 ? value / range.total * 100 : 0, { maximumFractionDigits: 1 }));
  const models = <section className="quick-models" aria-label={m.provider.history.models}><dl>{history.models.slice(0, 5).map(model => <div key={model.name}><dt title={model.name}>{model.name}</dt><dd title={m.provider.history.modelTokens(model.totalTokens)}>{percentage(model.totalTokens)}</dd></div>)}</dl>{!history.models.length && <p className="quick-info">{m.provider.history.noModels}</p>}{history.models.length > 5 && <details className="quick-more-models"><summary>{m.provider.history.moreModels(history.models.length - 5)}</summary><dl>{history.models.slice(5).map(model => <div key={model.name}><dt title={model.name}>{model.name}</dt><dd>{percentage(model.totalTokens)}</dd></div>)}</dl></details>}</section>;
  const trend = <div className="quick-inline-trend"><h3>{m.provider.usageTrend}</h3><div className="quick-sparkbars" role="img" aria-label={chartLabel}>{bars}</div></div>;
  const totals = <dl className="quick-usage-totals">{rows.map(([label, text, title]) => <div key={label}><dt>{label}</dt><dd title={title}>{text}</dd></div>)}</dl>;
  const exclusions = <>
    {unpriced && <p className="quick-info quick-unpriced">{unpriced}</p>}
    <UnpricedModels models={range.unpricedModels}/>
  </>;
  const noteBody = <p>{sentences(m.provider.history.noteIntro, history.partial && m.provider.history.notePartial, unrecorded > 0 && m.provider.history.noteUnrecorded(unrecorded), providerId === 'claude' && m.provider.history.claudeRetention, m.provider.history.noteDollars, history.rateTableDate && m.provider.history.ratesUpdated(formatDay(history.rateTableDate, true)), providerId === 'codex' ? m.provider.history.noteCodexRates : m.provider.history.noteClaudeRates, m.provider.history.noteExcluded, providerId === 'claude' && m.provider.history.noteCacheWrites, m.provider.history.noteUnpriced, scanned)}</p>;
  if (view === 'models') return <section className="usage-history" aria-label={m.provider.history.models}>{models}{trend}</section>;
  const count = (day: UsageDay | null | undefined) => day ? short(day.totalTokens) : tokens(day);
  const counts = [count(today), count(yesterday), range.start === null ? m.provider.history.noRecords : short(range.total)];
  return <section className="usage-history" aria-label={m.provider.history.label}>
    <dl className="dial-counts">{rows.map(([label,, title], index) =>
      <div key={index}><dt>{index ? label : m.provider.dial.today}</dt><dd title={title}>{counts[index]}</dd></div>)}</dl>
    <details className="dial-value"><summary>{range.priced ? m.panel.costs.estimatedValue : m.provider.history.recordedThisDevice}
      {(history.partial || range.unpriced > 0) && <span>{m.provider.history.partial}</span>}</summary>
      {range.priced && totals}{exclusions}{noteBody}
    </details>
  </section>;
}
