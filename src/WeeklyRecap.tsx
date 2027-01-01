import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { dayValue } from './coverage';
import { formatDay, short } from './format';
import { m } from './i18n';
import { activeLocale, num } from './i18n/runtime';
import { Icon } from './icons';
import type { UsageDay, UsageHistory } from './model';
import { weeklyRecap } from './recordedWeek';
import './weeklyRecap.css';

const pageDays = 42;
const weekdayIndex = (date: string) => (new Date(date).getUTCDay() + 6) % 7;
const dateRange = (days: UsageDay[]) => formatDay(days[0].date) + ' – ' + formatDay(days[days.length - 1].date);

function intensity(tokens: number | undefined, peak: number) {
  if (tokens === undefined) return 'missing';
  if (!tokens) return '0';
  return String(Math.ceil(Math.sqrt(tokens / peak) * 4));
}

function dayCaption(history: UsageHistory, day: UsageDay) {
  const reading = dayValue(history, day);
  return formatDay(day.date, true) + ' · ' + (reading ? m.provider.history.tokens(num(reading.totalTokens)) : m.provider.history.notRecorded);
}

function Weekdays() {
  const formatter = new Intl.DateTimeFormat(activeLocale(), { weekday: 'short', timeZone: 'UTC' });
  return <div className="recap-weekdays" aria-hidden="true">
    {Array.from({ length: 7 }, (_, i) => <span key={i}>{formatter.format(Date.UTC(2024, 0, i + 1))}</span>)}
  </div>;
}

function Heatmap({ history }: { history: UsageHistory }) {
  const { days } = history;
  const labels = m.provider.recap;
  const [selection, select] = useState<string>();
  const index = days.findIndex(day => day.date === selection);
  const current = index < 0 ? days.length - 1 : index;
  const grid = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);
  // Pages end on Sunday, with the newest page containing the current week.
  const end = days.length + 6 - weekdayIndex(days[days.length - 1].date);
  const pageEnd = end - Math.floor((end - 1 - current) / pageDays) * pageDays;
  const start = Math.max(0, pageEnd - pageDays);
  const visible = days.slice(start, pageEnd);
  const peak = Math.max(1, ...days.map(day => day.totalTokens));

  useLayoutEffect(() => {
    if (focusNext.current) grid.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
    focusNext.current = false;
  }, [current]);

  function move(event: KeyboardEvent) {
    const right = document.dir === 'rtl' ? -1 : 1;
    const positions: Record<string, number> = {
      ArrowRight: current + right, ArrowLeft: current - right, ArrowUp: current - 7, ArrowDown: current + 7,
      Home: 0, End: days.length - 1, PageUp: current - pageDays, PageDown: current + pageDays,
    };
    if (typeof positions[event.key] !== 'number') return;
    event.preventDefault();
    const next = Math.max(0, Math.min(days.length - 1, positions[event.key]));
    if (current === next) return;
    focusNext.current = true;
    select(days[next].date);
  }

  return <section className="recap-calendar" aria-label={labels.heatmap}>
    <div className="recap-nav">
      <button aria-label={labels.earlier} disabled={!start} onClick={() => select(days[start - 1].date)}><Icon name="chevron" size={16}/></button>
      <span>{dateRange(visible)}</span>
      <button aria-label={labels.later} disabled={pageEnd >= days.length} onClick={() => select(days[Math.min(pageEnd + pageDays, days.length) - 1].date)}><Icon name="chevron" size={16}/></button>
    </div>
    <Weekdays/>
    <div className="recap-days" ref={grid} onKeyDown={move} role="group" aria-label={labels.heatmap}>
      {visible.map((day, i) => {
        const active = current === start + i;
        const caption = dayCaption(history, day);
        return <button key={day.date} tabIndex={active ? 0 : -1} aria-pressed={active} title={caption} aria-label={caption}
          data-level={intensity(dayValue(history, day)?.totalTokens, peak)} onClick={() => select(day.date)}
          style={i === 0 ? { gridColumnStart: weekdayIndex(day.date) + 1 } : undefined}>
          {num(Number(day.date.slice(-2)))}
        </button>;
      })}
    </div>
    <div className="recap-selection" aria-live="polite">{dayCaption(history, days[current])}</div>
    <div className="recap-scale">{labels.less}{[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level}/>)}{labels.more}</div>
  </section>;
}

function WeekSummary({ history }: { history: UsageHistory }) {
  const { total, partial, busiest, change, model } = weeklyRecap(history);
  const labels = m.provider.recap;
  return <div className="recap-summary">
    <div className="recap-period">{dateRange(history.days.slice(-7))}{partial && <span>{m.provider.history.partial}</span>}</div>
    <div className="recap-total">
      {total === undefined ? <strong>{m.provider.history.notRecorded}</strong>
        : <strong title={m.provider.history.recordedTokens(total)}>{m.provider.history.tokens(short(total))}</strong>}
      {change !== undefined && <span><bdi>{num(change, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' })}</bdi> {labels.comparison}</span>}
    </div>
    {busiest && <div className="recap-stat"><span>{labels.peak}</span><b>{formatDay(busiest.date)} · {short(busiest.totalTokens)}</b></div>}
    {model && <div className="recap-stat"><span>{labels.model}</span><bdi>{model}</bdi></div>}
    {partial && <p>{labels.incomplete}</p>}
  </div>;
}

export function WeeklyRecap({ history }: { history: UsageHistory }) {
  return <section className="weekly-recap" aria-label={m.provider.recap.title}>
    <WeekSummary history={history}/>
    <Heatmap history={history}/>
  </section>;
}
