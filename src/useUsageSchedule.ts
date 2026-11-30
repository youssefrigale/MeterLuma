import { useEffect, useReducer, useRef } from 'react';

export interface ConnectionHealth {
  attemptedAt?: number;
  lastSuccessAt?: number;
  nextRefreshAt?: number;
}
interface Outcome<T> {
  value?: T;
  error?: string;
  retryAt?: number;
  succeededAt?: number;
}
export interface UsageJob<T> {
  key: string;
  connection: string;
  read: (fresh: boolean) => Promise<Outcome<T>>;
  interval: (value?: T) => number;
}
interface Reading<T> extends Outcome<T>, ConnectionHealth {
  loading: boolean;
  attemptedAt: number;
  finishedAt?: number;
}

// Each history scan and provider request has its own deadline. A slow or rate-limited
// source must never delay another source, including after WebKit resumes a suspended timer.
export function useUsageSchedule<T>(jobs: UsageJob<T>[], normalInterval: number) {
  const currentJobs = useRef(jobs);
  currentJobs.current = jobs;
  const checkDue = useRef<() => void>(undefined);
  const readings = useRef(new Map<string, Reading<T>>()).current;
  const [revision, redraw] = useReducer((number: number) => number + 1, 0);
  const keys = JSON.stringify(jobs.map(job => job.key));

  function start(job: UsageJob<T>, fresh: boolean) {
    const previous = readings.get(job.key);
    const attemptedAt = Date.now();
    if (previous?.loading || (previous?.retryAt ?? 0) > attemptedAt) return;
    const reading: Reading<T> = { ...previous, attemptedAt, loading: true, nextRefreshAt: undefined };
    readings.set(job.key, reading);
    redraw();
    void job.read(fresh).catch((): Outcome<T> => ({ error: 'Usage could not be read. Try refreshing.' })).then(outcome => {
      if (readings.get(job.key) !== reading) return; // Removed, replaced, or unmounted during the lookup.
      readings.set(job.key, { ...outcome, loading: false, attemptedAt, finishedAt: Date.now(), lastSuccessAt: outcome.succeededAt ?? previous?.lastSuccessAt });
      redraw();
    });
  }
  function deadline(job: UsageJob<T>, reading: Reading<T>) {
    if (reading.loading) return undefined;
    if (reading.retryAt && reading.retryAt > reading.attemptedAt) return reading.retryAt + 1000;
    return Math.max(reading.attemptedAt + job.interval(reading.value), (reading.finishedAt ?? reading.attemptedAt) + 1000);
  }
  useEffect(() => () => { readings.clear(); }, [readings]);
  useEffect(() => {
    const active = currentJobs.current;
    for (const key of readings.keys()) {
      if (!active.some(job => job.key === key)) readings.delete(key);
    }
    active.forEach(job => { if (!readings.has(job.key)) start(job, false); });

    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      const now = Date.now();
      let next = Infinity;
      for (const job of currentJobs.current) {
        const reading = readings.get(job.key);
        if (!reading) continue;
        const due = deadline(job, reading);
        if (due === undefined) continue;
        if (due <= now || (now < reading.attemptedAt && (reading.retryAt ?? 0) <= now)) start(job, false);
        else next = Math.min(next, due);
      }
      if (Number.isFinite(next)) timer = window.setTimeout(schedule, Math.min(2_147_483_647, Math.max(1, next - now)));
    }
    checkDue.current = schedule;
    schedule();
    const resume = () => { if (document.visibilityState !== 'hidden') schedule(); };
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => { checkDue.current = undefined; window.clearTimeout(timer); window.removeEventListener('focus', resume); document.removeEventListener('visibilitychange', resume); };
  }, [revision, keys, normalInterval, readings]);

  function get(job: UsageJob<T>) {
    const reading = readings.get(job.key);
    return reading && { ...reading, nextRefreshAt: deadline(job, reading) };
  }
  function refresh(connection?: string) {
    for (const job of currentJobs.current) if (connection === undefined || job.connection === connection) start(job, true);
  }
  function invalidate(connection: string) {
    for (const job of currentJobs.current) if (job.connection === connection) readings.delete(job.key);
    // Wait for a disconnect/credential change's accompanying settings update before doing I/O.
    // Reconciliation will restart only jobs still selected with the new credentials.
    redraw();
  }
  const next = Math.min(...jobs.map(job => get(job)?.nextRefreshAt ?? Infinity));
  return { get, refresh, invalidate, recheck: () => checkDue.current?.(), nextRefreshAt: Number.isFinite(next) ? next : null };
}
