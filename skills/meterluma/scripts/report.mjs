import { realpathSync, openSync, closeSync, fstatSync, readSync, lstatSync, constants } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { liveCodex } from './codex.mjs';

const providers = ['codex', 'claude', 'cursor'];
const windows = {
  codex: ['Session', 'Weekly'],
  claude: ['Session', 'Weekly', 'Sonnet', 'Opus', 'Fable'],
  cursor: ['Monthly', 'Cursor models', 'Other models'],
};
const minute = 60000;
const day = 1440 * minute;

// Neither the raw document nor parse errors (which can quote it) belong in chat.
function readJson(file, limit) {
  if (!isAbsolute(file) || file.startsWith('\\\\') || file.startsWith('//') ||
      !file.toLowerCase().endsWith('.json') || !lstatSync(file).isFile()) throw Error();
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const { size } = fstatSync(fd);
    if (size < 2 || size > limit) throw Error();
    const bytes = Buffer.alloc(size);
    for (let i = 0; i < size;) {
      const n = readSync(fd, bytes, i, size - i, i);
      if (!n) throw Error();
      i += n;
    }
    return JSON.parse(bytes.toString('utf8'));
  } finally { closeSync(fd); }
}

function metric(row, provider, fetched, now, project) {
  const { label, usedPercent: used, resetAt: reset, periodMinutes: period } = row ?? {};
  if (!windows[provider].includes(label) || !Number.isFinite(used) || used < 0 || used > 10000) return [];
  if (reset == null ? now - fetched > 5 * minute :
      !Number.isSafeInteger(reset) || reset <= now || reset > now + 366 * day) return [];
  const result = {
    window: label,
    remainingPercent: Math.max(0, Math.round((100 - used) * 100) / 100),
    resetsAt: reset == null ? null : new Date(reset).toISOString(),
    minutesToReset: reset == null ? null : Math.ceil((reset - now) / minute),
  };
  // Measure elapsed time at collection, never let a saved reading improve with age.
  if (project && reset && Number.isInteger(period) && period > 0 && period <= 525600) {
    const duration = period * minute;
    const elapsed = fetched - (reset - duration);
    if (elapsed >= Math.max(minute, duration * 0.05) && elapsed < duration) {
      result.projectedUsedPercentAtReset = Math.round(used * duration / elapsed * 10) / 10;
      if (used > 0 && used < 100 && used * duration > 100 * elapsed) {
        result.estimatedExhaustionAt = new Date(fetched + elapsed * (100 - used) / used).toISOString();
      }
    }
  }
  return [result];
}

export function report(doc, now, provider, source = 'export') {
  if (doc?.formatVersion !== 2 || doc.mode !== 'live' || !Array.isArray(doc.providers) ||
      doc.providers.length > 100 || !Number.isFinite(Date.parse(doc.exportedAt)) ||
      Date.parse(doc.exportedAt) > now) throw Error();
  const accounts = [];
  const counts = new Map();
  for (const row of doc.providers) {
    const id = row?.provider;
    if (!providers.includes(id) || (provider && id !== provider)) continue;
    const profile = (counts.get(id) ?? 0) + 1;
    counts.set(id, profile);
    const fetched = row.fetchedAt;
    const age = now - fetched;
    const cached = row.cached === true;
    const allowed = row.quotas === (id === 'cursor' ? 'unofficial' : 'official') &&
      (cached || (row.cached === false && row.quotaState === 'live')) &&
      Number.isSafeInteger(fetched) && age >= 0 && age <= day &&
      fetched <= Date.parse(doc.exportedAt) && Array.isArray(row.metrics) && row.metrics.length <= 16;
    const metrics = allowed ? row.metrics.flatMap(item =>
      metric(item, id, fetched, now, !cached && age <= 15 * minute)) : [];
    accounts.push(metrics.length ? {
      provider: id, profile, status: cached ? 'cached' : source,
      asOf: new Date(fetched).toISOString(), ageMinutes: Math.floor(age / minute),
      unofficial: id === 'cursor', metrics,
    } : { provider: id, profile, status: 'unavailable' });
  }
  return { checkedAt: new Date(now).toISOString(), source, accounts };
}

function cache() {
  const base = process.platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? process.env.LOCALAPPDATA : undefined;
  if (!base) throw Error();
  const json = readJson(join(base, 'app.meterluma.desktop', 'quota-snapshots-v1.json'), 1048576);
  const entries = Object.values(json.entries);
  if (entries.length > 16) throw Error();
  return entries.map(({ snapshot }) => ({
    provider: snapshot.id, fetchedAt: snapshot.fetchedAt, metrics: snapshot.metrics,
    cached: true, quotas: snapshot.id === 'cursor' ? 'unofficial' : 'official',
  }));
}

async function main(args) {
  const [mode, value, filter] = args;
  if (mode === '--live-codex' && args.length === 1) {
    const row = await liveCodex();
    const now = Date.now();
    return report({ formatVersion: 2, mode: 'live', exportedAt: new Date(now).toISOString(),
      providers: [row] }, now, 'codex', 'live-cli');
  }
  if (mode === '--cached' && args.length === 2 && providers.includes(value)) {
    const rows = cache();
    const now = Date.now();
    return report({ formatVersion: 2, mode: 'live', exportedAt: new Date(now).toISOString(),
      providers: rows }, now, value, 'cached');
  }
  if (args.length > 3 || (args.length && mode !== '--file') || (mode && !value) ||
      (filter !== undefined && !providers.includes(filter))) throw Error();
  const path = value === 'default' || !value ? join(homedir(), 'MeterLuma-usage.json') : value;
  const doc = readJson(path, 8 * 1024 * 1024);
  return report(doc, Date.now(), filter);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).then(result => console.log(JSON.stringify(result))).catch(() => {
    console.error('Reading unavailable. Check the selected source or save a fresh MeterLuma usage JSON export.');
    process.exitCode = 1;
  });
}
