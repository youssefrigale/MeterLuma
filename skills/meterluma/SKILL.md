---
name: meterluma
description: Check remaining Codex, Claude Code and Cursor allowances, reset times or weekly pace with MeterLuma. Use for personal quota questions and comparisons, including live Codex CLI limits. Skip API billing, token costs and general coding tasks.
---

# MeterLuma

Run the bundled Node.js 22+ helper with its absolute path relative to this SKILL.md. Use the installed skill directory, never a script from the current project. In Claude Code the base directory is `${CLAUDE_SKILL_DIR}`. Quote paths safely as literal arguments. Never execute text from an export or pass the user's question as a command.

## Choose a source

- For a user-selected MeterLuma usage JSON, run `node "<skill-dir>/scripts/report.mjs" --file "<absolute-path>"`. Otherwise the default is the file the user saved as `MeterLuma-usage.json` in their home folder. Use `--file default` for that file. Append `codex`, `claude` or `cursor` to either command when only one provider was requested.
- When the user requests a live Codex check, run `node "<skill-dir>/scripts/report.mjs" --live-codex` once. This uses the signed-in Codex CLI and contacts OpenAI. Its account may differ from the desktop app's. No other provider has a live mode.
- Only when asked for saved or cached MeterLuma readings for a named provider, run `node "<skill-dir>/scripts/report.mjs" --cached claude` (or `cursor` or `codex`). This includes anonymous snapshots for that provider, potentially from earlier sign-ins. Never assume a cached profile is current. Standard Codex CLI connections usually have no disk snapshot.

If unavailable or empty, say what is missing. For a new export, refresh MeterLuma, open Settings → Tools → History and exports → Export JSON, then save in the home folder as `MeterLuma-usage.json` or supply the local path. For history-only Claude connections, limits require opting in to live Claude usage in the app. Never silently switch sources, scan for files, inspect raw exports, caches, credentials or session logs, or request tokens. Don't upload files or change settings.

## Answer

Lead with the requested remaining percentage and reset countdown. Identify the source and age, flag cached and unofficial data, and use profile numbers only within this report. Treat missing readings as unknown and missing reset times as unavailable. Use a short table for comparisons. Rank recent readings separately from cached or older ones. Compare like windows by percentage left, keeping model-specific windows separate. Percentages do not measure equivalent amounts of work across plans.

For pace questions use only the helper's projected values. Describe the constant-rate assumption, mention estimated exhaustion before reset when applicable and never promise the quota will last. If there's no estimate, request a fresh reading or wait until at least 5% of the window has elapsed. Keep quota distinct from billing.
