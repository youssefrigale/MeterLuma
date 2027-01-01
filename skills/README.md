# MeterLuma for Codex and Claude Code

[**Install online**](https://meterluma.com/skill/#install) · [Inspect the skill](meterluma/SKILL.md) · [Inspect the installer](install.mjs)

Check remaining usage, reset times and weekly pace from either agent. Free for [personal use](../LICENSE).

## Install

With [Node.js 22+](https://nodejs.org/en/download) and your agent installed, run one command in Terminal on macOS or PowerShell on Windows. The command fetches the installer directly from meterluma.com. Confirm the npx prompt if it appears. If PowerShell blocks the npx script, use `npx.cmd` in place of `npx`.

| Install for | Command |
| --- | --- |
| Both | `npx https://meterluma.com/skill/1.0.0.tgz both` |
| Codex | `npx https://meterluma.com/skill/1.0.0.tgz codex` |
| Claude Code | `npx https://meterluma.com/skill/1.0.0.tgz claude` |

Restart Codex and type `$meterluma` or restart Claude Code and type `/meterluma`.

The installer copies the skill into `~/.agents/skills/meterluma` for Codex or `~/.claude/skills/meterluma` for Claude Code. Running the command again skips identical installations. It stops before writing if a selected folder contains a conflicting version. Move that folder aside to upgrade or uninstall. For a custom skills directory, copy [meterluma](meterluma/) there from a checkout.

## Choose the right reading

- **Compare providers.** Refresh [MeterLuma](https://meterluma.com/) and open **Settings → Tools → History and exports → Export JSON**. Save as `MeterLuma-usage.json` in your home folder or specify its absolute local path in your question. Export again after usage changes. Both agents support MeterLuma 0.1.9 usage exports (format 2) for Codex, Claude and Cursor.
- **Live Codex.** Ask explicitly for a live Codex check. The installed Codex CLI uses its own active sign-in and contacts OpenAI for limits. This works without a desktop export. A different profile in MeterLuma may show a different result.
- **Saved limits.** Ask for cached Claude or Cursor usage. Anonymous app snapshots may include prior sign-ins. They don't establish which account is active. Local Codex CLI readings usually have no disk snapshot. Claude quota readings need live usage enabled in Connections. Cursor readings are unofficial.
- **Pace.** Ask “Will my weekly allowance last until reset?” A projection assumes steady usage. It needs a known period, at least one minute and 5% elapsed, and a non-cached reading no more than 15 minutes old. Reset windows that have ended, readings over 24 hours old and readings without reset times over five minutes old are omitted.

The helper reads JSON locally. Your agent and its AI provider may see the resulting percentages, windows, reset times and projections. The helper omits account names, identities, history, credentials and billing details. Never attach a raw export. [Privacy details](../PRIVACY.md#optional-skill-for-codex-and-claude-code)

## Verify

The [package manifest](package.json) lists the included files. There are no runtime dependencies beyond Node.js and the selected agent. From the repository root, run `node --test skills/skill.test.mjs` for synthetic tests. To inspect the package locally, run `npm pack --ignore-scripts` in the skills folder.
