# MeterLuma for Codex and Claude Code

[**Download MeterLuma Skill 1.0.0**](https://github.com/youssefrigale/MeterLuma/raw/main/skills/MeterLuma-Skill-1.0.0.zip) · [Inspect the skill](meterluma/SKILL.md) · [Inspect the installer](install.mjs)

Check remaining usage, reset times and weekly pace from either agent. Free for [personal use](../LICENSE). Requires [Node.js 22+](https://nodejs.org/en/download) on macOS or Windows and a local agent with permission to run Node.

## Install

Extract the ZIP and open Terminal or PowerShell in the folder containing `install.mjs`. If you cloned this repository, open its `skills` folder instead. Run one command.

| Agent | Install command | Try it after restarting the agent |
| --- | --- | --- |
| Codex | `node install.mjs codex` | `$meterluma Check my live Codex limits.` |
| Claude Code | `node install.mjs claude` | `/meterluma How much cached Claude usage is left?` |
| Both | `node install.mjs both` | `/meterluma Compare my weekly limits from my export.` |

The installer copies this skill to `~/.agents/skills/meterluma` for Codex or `~/.claude/skills/meterluma` for Claude Code. It leaves existing installations alone. For a custom skills directory, copy the extracted `meterluma` folder there manually. Move that folder aside to uninstall or before upgrading. Restart your agent after changes.

## Choose the right reading

- **Compare providers.** Refresh [MeterLuma](https://meterluma.com/) and open **Settings → Tools → History and exports → Export JSON**. Save as `MeterLuma-usage.json` in your home folder or specify its absolute local path in your question. Export again after usage changes. Both agents support MeterLuma 0.1.9 usage exports (format 2) for Codex, Claude and Cursor.
- **Live Codex.** Ask explicitly for a live Codex check. The installed Codex CLI uses its own active sign-in and contacts OpenAI for limits. This works without a desktop export. A different profile in MeterLuma may show a different result.
- **Saved limits.** Ask for cached Claude or Cursor usage. Anonymous app snapshots may include prior sign-ins. They don't establish which account is active. Local Codex CLI readings usually have no disk snapshot. Claude quota readings need live usage enabled in Connections. Cursor readings are unofficial.
- **Pace.** Ask “Will my weekly allowance last until reset?” A projection assumes steady usage. It needs a known period, at least one minute and 5% elapsed, and a non-cached reading no more than 15 minutes old. Reset windows that have ended, readings over 24 hours old and readings without reset times over five minutes old are omitted.

The helper reads JSON locally. Your agent and its AI provider may see the resulting percentages, windows, reset times and projections. The helper omits account names, identities, history, credentials and billing details. Never attach a raw export. [Privacy details](../PRIVACY.md#optional-skill-for-codex-and-claude-code)

## Verify

SHA-256 of the ZIP is `18f8d5684b6e3485f53079fd5656ca944c987033c454613f60aac6082abc6340`. Check with `shasum -a 256 MeterLuma-Skill-1.0.0.zip` on Mac or `Get-FileHash .\MeterLuma-Skill-1.0.0.zip` in PowerShell.

From the repository root, run `node --test skills/skill.test.mjs` for synthetic tests. Rebuild the same ZIP with `python3 skills/package.py`. The ZIP includes only the installer, helper scripts, skill instructions, interface metadata, mark and license.
