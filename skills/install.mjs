#!/usr/bin/env node
import { constants, copyFileSync, mkdirSync, lstatSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const files = ['SKILL.md', 'LICENSE', 'agents/openai.yaml', 'assets/mark.svg', 'scripts/report.mjs', 'scripts/codex.mjs'];
const targets = { codex: ['.agents'], claude: ['.claude'], both: ['.agents', '.claude'] };
const choice = process.argv[2];
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error('MeterLuma requires Node.js 22 or newer.');
  process.exit(1);
}
if (process.argv.length !== 3 || !Object.hasOwn(targets, choice)) {
  console.error('Choose codex, claude or both as the last argument.');
  process.exit(1);
}
const source = join(dirname(fileURLToPath(import.meta.url)), 'meterluma');
const destinations = targets[choice].map(folder => join(homedir(), folder, 'skills', 'meterluma'));
const created = [];
try {
  for (const path of files) if (!lstatSync(join(source, path)).isFile()) throw Error('Incomplete skill folder.');
  // Check both destinations before any writes. Never replace a modified skill.
  const missing = destinations.filter(dest => {
    const entry = lstatSync(dest, { throwIfNoEntry: false });
    if (!entry) return true;
    if (!entry.isDirectory() ||
        !['agents', 'assets', 'scripts'].every(folder => lstatSync(join(dest, folder), { throwIfNoEntry: false })?.isDirectory()) ||
        !files.every(path => {
          const file = join(dest, path);
          const stat = lstatSync(file, { throwIfNoEntry: false });
          const expected = readFileSync(join(source, path));
          return stat?.isFile() && stat.size === expected.length && readFileSync(file).equals(expected);
        })) throw Error('Different files already exist at ' + dest + '. Move that folder aside first.');
    return false;
  });
  for (const dest of missing) {
    mkdirSync(dirname(dest), { recursive: true });
    mkdirSync(dest);
    created.push(() => rmdirSync(dest));
    for (const folder of ['agents', 'assets', 'scripts']) {
      mkdirSync(join(dest, folder));
      created.push(() => rmdirSync(join(dest, folder)));
    }
    for (const path of files) {
      const target = join(dest, path);
      copyFileSync(join(source, path), target, constants.COPYFILE_EXCL);
      created.push(() => unlinkSync(target));
    }
  }
  for (const dest of destinations) console.log((missing.includes(dest) ? 'Installed ' : 'Already installed ') + dest);
  if (choice !== 'claude') console.log('Restart Codex and type $meterluma');
  if (choice !== 'codex') console.log('Restart Claude Code and type /meterluma');
} catch (error) {
  for (const undo of created.reverse()) { try { undo(); } catch { /* Preserve unexpected files. */ } }
  console.error(error.message);
  process.exitCode = 1;
}
