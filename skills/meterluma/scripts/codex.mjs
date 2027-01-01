import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';

export function codexRow(result, fetchedAt) {
  const bucket = result.rateLimitsByLimitId?.codex ?? result.rateLimits;
  if (!bucket || (bucket.limitId && bucket.limitId !== 'codex')) throw Error();
  const metrics = ['primary', 'secondary'].flatMap(key => {
    const data = bucket[key];
    if (!data) return [];
    const minutes = data.windowDurationMins;
    const label = minutes == null ? (key === 'primary' ? 'Session' : 'Weekly')
      : minutes === 10080 ? 'Weekly' : minutes > 0 && minutes <= 300 ? 'Session' : null;
    if (!label) return [];
    return [{ label, usedPercent: data.usedPercent, periodMinutes: minutes,
      resetAt: data.resetsAt == null ? null : Number.isSafeInteger(data.resetsAt) ? data.resetsAt * 1000 : NaN }];
  });
  return { provider: 'codex', quotas: 'official', cached: false, quotaState: 'live', fetchedAt, metrics };
}

// Resolve a native executable or the official npm launcher without a shell or a project-relative PATH.
function command() {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(dir) || dir === process.cwd()) continue;
    const exe = join(dir, process.platform === 'win32' ? 'codex.exe' : 'codex');
    if (existsSync(exe)) return [exe];
    if (process.platform === 'win32') {
      const js = join(dir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
      if (existsSync(js)) return [process.execPath, js];
    }
  }
  throw Error();
}

// Only the installed CLI handles the current login. Never start a model turn or send a prompt.
export function liveCodex() {
  const [bin, ...prefix] = command();
  return new Promise((resolve, reject) => {
    const child = spawn(bin, [...prefix, 'app-server', '--listen', 'stdio://'], {
      cwd: homedir(), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    let waiting = 0, bytes = 0, pending = '', done = false;
    const timer = setTimeout(() => finish(), 15000);
    function finish(row) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.stdin.destroy();
      child.stdout.destroy();
      child.kill();
      if (row) resolve(row);
      else reject(Error());
    }
    const send = request => child.stdin.write(JSON.stringify(request) + '\n');
    for (const emitter of [child, child.stdin, child.stdout]) emitter.on('error', () => finish());
    child.on('close', () => finish());
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      bytes += Buffer.byteLength(chunk);
      if (bytes > 1048576) return finish();
      const lines = (pending + chunk).split('\n');
      pending = lines.pop();
      try {
        for (const line of lines) {
          if (!line.trim()) continue;
          const msg = JSON.parse(line);
          if (msg.method || msg.id !== waiting) continue;
          if (msg.error || !msg.result) return finish();
          if (waiting === 1) return finish(codexRow(msg.result, Date.now()));
          waiting = 1;
          send({ method: 'initialized', params: {} });
          send({ id: 1, method: 'account/rateLimits/read' });
        }
      } catch { finish(); }
    });
    send({ id: 0, method: 'initialize', params: {
      clientInfo: { name: 'meterluma', title: 'MeterLuma', version: '1.0.0' },
    } });
  });
}
