import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { report } from './meterluma/scripts/report.mjs';
import { codexRow } from './meterluma/scripts/codex.mjs';

const now = Date.UTC(2027, 0, 1);
const minute = 60000;
const weekly = { label: 'Weekly', periodMinutes: 10080, usedPercent: 80, resetAt: now + 5040 * minute };
const profile = { provider: 'codex', cached: false, quotas: 'official', quotaState: 'live', fetchedAt: now,
  metrics: [weekly], account: 'PRIVATE', history: { notes: 'PRIVATE' } };
const file = { formatVersion: 2, mode: 'live', exportedAt: new Date(now).toISOString(), providers: [profile] };
const single = fields => report({ ...file, providers: [{ ...profile, ...fields }] }, now).accounts[0];

test('remaining allowance, reset and pace use the measurement time', () => {
  const [m] = single({}).metrics;
  assert.equal(m.remainingPercent, 20);
  assert.equal(m.minutesToReset, 5040);
  assert.equal(m.projectedUsedPercentAtReset, 160);
  assert.equal(m.estimatedExhaustionAt, new Date(now + 1260 * minute).toISOString());
  assert.equal(single({ fetchedAt: now - 16 * minute }).metrics[0].estimatedExhaustionAt, undefined);
  assert.equal(single({ metrics: [{ ...weekly, resetAt: now + 9900 * minute }] }).metrics[0].projectedUsedPercentAtReset, undefined);
  assert.equal(single({ metrics: [{ ...weekly, usedPercent: 102 }] }).metrics[0].remainingPercent, 0);
});

test('profile separation, model windows, no account or arbitrary text, no on-demand spending', () => {
  const claude = { ...profile, provider: 'claude', metrics: [weekly, { ...weekly, label: 'Sonnet' }, { ...weekly, label: 'PRIVATE' }] };
  const cursor = { ...profile, provider: 'cursor', quotas: 'unofficial', metrics: [{ ...weekly, label: 'Monthly' }, { ...weekly, label: 'On-demand' }] };
  const doc = { ...file, providers: [profile, claude, claude, cursor] };
  assert.deepEqual(report(doc, now, 'claude').accounts.map(r => r.profile), [1, 2]);
  const result = report(doc, now);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|On-demand/);
  assert.equal(result.accounts[1].metrics.length, 2);
  assert.equal(result.accounts[3].unofficial, true);
});

test('reject demo and stale, unavailable, malformed or missing readings', () => {
  for (const bad of [{ mode: 'demo' }, { formatVersion: 3 }, { exportedAt: 'bad' }])
    assert.throws(() => report({ ...file, ...bad }, now));
  for (const bad of [{ fetchedAt: now + 1 }, { fetchedAt: now - 86400001 }, { quotas: 'none' },
    { quotaState: 'rate_limited' }, { metrics: [{ ...weekly, usedPercent: null }] },
    { metrics: [{ ...weekly, resetAt: now }] }, { fetchedAt: now - 6 * minute, metrics: [{ ...weekly, resetAt: null }] }])
    assert.equal(single(bad).status, 'unavailable');
  assert.equal(single({ metrics: [{ ...weekly, usedPercent: 0, resetAt: null }] }).metrics[0].remainingPercent, 100);
  const cached = single({ cached: true, quotaState: 'rate_limited' });
  assert.equal(cached.status, 'cached');
  assert.equal(cached.metrics[0].estimatedExhaustionAt, undefined);
});

test('Codex named bucket overrides fallback, including a weekly-only primary', () => {
  const row = codexRow({ rateLimitsByLimitId: { codex: { primary: {
    windowDurationMins: 10080, resetsAt: weekly.resetAt / 1000, usedPercent: 80 } } },
    rateLimits: { primary: { usedPercent: 10 } } }, now);
  assert.deepEqual(row.metrics, [weekly]);
  assert.throws(() => codexRow({ rateLimits: { limitId: 'other' } }, now));
});

test('install in a disposable home for both agents, read export and cache, preserve existing skills', t => {
  const home = mkdtempSync(join(tmpdir(), 'MeterLuma test '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: home };
  const run = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8', env });
  const installer = join(import.meta.dirname, 'install.mjs');
  assert.equal(run(installer, 'both').status, 0);
  assert.match(run(installer, 'both').stdout, /Already installed/);
  const snapshot = { ...profile, fetchedAt: Date.now(), metrics: [{ ...weekly, resetAt: Date.now() + 3600000 }] };
  const exportPath = join(home, 'MeterLuma-usage.json');
  const cache = join(home, process.platform === 'darwin' ? 'Library/Caches' : '', 'app.meterluma.desktop');
  mkdirSync(cache, { recursive: true });
  writeFileSync(join(cache, 'quota-snapshots-v1.json'), JSON.stringify({ entries: { PRIVATE: { snapshot: { ...snapshot, id: 'claude' } } } }));
  for (const agent of ['.agents', '.claude']) {
    const skill = join(home, agent, 'skills', 'meterluma');
    assert.ok(existsSync(join(skill, 'SKILL.md')));
    const script = join(skill, 'scripts', 'report.mjs');
    writeFileSync(exportPath, JSON.stringify({ ...file, exportedAt: new Date().toISOString(), providers: [snapshot] }));
    const response = run(script, '--file', 'default', 'codex');
    assert.equal(JSON.parse(response.stdout).accounts[0].metrics[0].remainingPercent, 20);
    assert.doesNotMatch(response.stdout, /PRIVATE/);
    if (['darwin', 'win32'].includes(process.platform)) {
      const saved = run(script, '--cached', 'claude');
      assert.equal(JSON.parse(saved.stdout).accounts[0].status, 'cached');
      assert.doesNotMatch(saved.stdout, /PRIVATE/);
    }
    if (process.platform !== 'win32') {
      const link = join(home, agent, 'link.json');
      symlinkSync(exportPath, link);
      assert.equal(run(script, '--file', link).status, 1);
    }
    writeFileSync(exportPath, '{"PRIVATE":broken');
    const failed = run(script);
    assert.equal(failed.status, 1);
    assert.doesNotMatch(failed.stderr, /PRIVATE/);
  }
});

test('install one agent, add the other and preserve local edits', t => {
  const home = mkdtempSync(join(tmpdir(), 'MeterLuma install '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const run = choice => spawnSync(process.execPath, [join(import.meta.dirname, 'install.mjs'), choice], { env });
  const codex = join(home, '.agents', 'skills', 'meterluma', 'SKILL.md');
  const claude = join(home, '.claude', 'skills', 'meterluma', 'SKILL.md');
  assert.equal(run('wrong').status, 1);
  assert.equal(run('claude').status, 0);
  assert.equal(existsSync(codex), false);
  const saved = readFileSync(claude);
  writeFileSync(claude, 'my changes');
  assert.equal(run('both').status, 1);
  assert.equal(readFileSync(claude, 'utf8'), 'my changes');
  assert.equal(existsSync(codex), false);
  writeFileSync(claude, saved);
  assert.equal(run('both').status, 0);
  assert.deepEqual(readFileSync(codex), saved);
});
