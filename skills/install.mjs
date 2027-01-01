// Run from the extracted ZIP or this checkout. Copies only the published skill files.
import { constants, copyFileSync, mkdirSync, lstatSync, existsSync, unlinkSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const files = ['SKILL.md', 'LICENSE', 'agents/openai.yaml', 'assets/mark.svg', 'scripts/report.mjs', 'scripts/codex.mjs'];
const targets = { codex: ['.agents'], claude: ['.claude'], both: ['.agents', '.claude'] };
const choice = process.argv[2];
if (process.argv.length !== 3 || !Object.hasOwn(targets, choice)) {
  console.error('Choose an agent with node install.mjs codex, node install.mjs claude or node install.mjs both');
  process.exit(1);
}
const source = join(dirname(fileURLToPath(import.meta.url)), 'meterluma');
const destinations = targets[choice].map(folder => join(homedir(), folder, 'skills', 'meterluma'));
const created = [];
try {
  for (const path of files) if (!lstatSync(join(source, path)).isFile()) throw Error('Incomplete skill folder.');
  for (const dest of destinations) if (existsSync(dest)) throw Error('Already installed at ' + dest + '. Move that folder aside first.');
  for (const dest of destinations) {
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
  for (const dest of destinations) console.log('Installed ' + dest);
  console.log('Restart the selected agent and try $meterluma in Codex or /meterluma in Claude Code.');
} catch (error) {
  for (const undo of created.reverse()) { try { undo(); } catch { /* Preserve unexpected files. */ } }
  console.error(error.message);
  process.exitCode = 1;
}
