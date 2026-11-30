# Provider verification matrix

This matrix covers all 47 entries in the desktop app. The three core readers and 42 additional readers have implementation and fixture coverage. The remaining two entries open an external dashboard.

**Fixture date** identifies the latest local contract-suite run. Additional API checks use recorded or constructed provider-shaped responses. Local and CLI readers use synthetic files or process output. A passing fixture verifies the decoder for those inputs. **Last real check** records a dated observation from an installed app or official provider session when available. An empty live record means there is no documented positive account check in this review. The target desktop platforms are macOS and Windows x64. API readers use the same native request and mapper on both. Local and CLI readers additionally require the corresponding application, data location or executable on that platform.

| Provider | Connection method | Supported fields | Fixture date and host | Last real check and platform |
| --- | --- | --- | --- | --- |
| Claude Code | Local history and optional live OAuth quota | Local token history and opt-in live session and weekly limits. Live limits use existing Claude Code OAuth. | 2026-11-30 · macOS, fixture suite | 2026-11-30 · macOS, Claude Session shown by the installed app. Windows local history verified 2026-10-25. |
| Codex | Official CLI, local history, optional account token | Subscription windows, reset times, returned credits and recorded CLI token activity. | 2026-11-30 · macOS, fixture suite | 2026-11-30 · macOS, weekly allowance shown by the installed app. Windows CLI quota and subscription detail verified 2026-10-26. |
| Cursor | Desktop profile or supplied access token | Monthly allowance through an unofficial endpoint. No local token history. | 2026-11-30 · macOS, fixture suite | 2026-10-25 · Windows desktop quota. |
| DeepSeek | API | API credit balance, including USD and CNY balances. | 2026-11-30 · macOS, fixture suite | No dated account check |
| OpenRouter | API | Reported key spending and account credit balance when your key permits it. | 2026-11-30 · macOS, fixture suite | No dated account check |
| ElevenLabs | API | Monthly character allowance and reported subscription tier. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Synthetic | API | Current subscription request allowance and renewal time. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Venice | API | Reported USD and DIEM balances. DIEM is not treated as dollars. | 2026-11-30 · macOS, fixture suite | No dated account check |
| CrofAI | API | Available requests and credits reported by the usage API. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Nous Portal | API | Reported balance, monthly cap and subscription credits. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Pioneer | API | Reported billing usage and remaining free credits. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Antigravity | API | Production Cloud Code quota summary using a supplied Google OAuth access token. Shared and Argon pools stay separate. No local port discovery or token renewal. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Gemini CLI | API | Gemini Code Assist model quotas for a supplied OAuth access token and Cloud project. No project onboarding or credential renewal. | 2026-11-30 · macOS, fixture suite | No dated account check |
| GitHub Copilot | API | Personal AI Credits quota when the account exposes it. Organization billing is excluded. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Windsurf | API | Reported daily/weekly remaining quotas and extra balance. No credential renewal. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Devin | API | Reported daily/weekly remaining quotas and extra balance. No credential renewal. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Factory Droid | API | Default-organization Standard and Droid Core windows plus extra balance. Explicit short-lived access token; no credential renewal or encrypted login discovery. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Factory Droid Europe | API | Default-organization Standard and Droid Core windows plus extra balance. Explicit short-lived access token; no credential renewal or encrypted login discovery. EU endpoint only. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Grok | API | Grok CLI shared weekly pool. No OAuth refresh or credential writes. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Kimi Code | API | Counter-based session and weekly usage. No credential refresh. | 2026-11-30 · macOS, fixture suite | No dated account check |
| MiniMax | API | Reported session and weekly Token Plan quota percentages. | 2026-11-30 · macOS, fixture suite | No dated account check |
| MiniMax China | API | Mainland China Token Plan quota. Uses a separate regional key. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Z.ai | API | GLM Coding Plan session, weekly and web-search quotas. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Z.ai China (BigModel) | API | China-region GLM Coding Plan quotas. Its key is never tried against the international endpoint. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Ollama Cloud | API | Ollama Cloud monthly included and purchased credits, or legacy session/weekly limits. Uses your Cloud API key; local models are excluded. | 2026-11-30 · macOS, fixture suite | No dated account check |
| OpenCode Go / Go Plus | API | Session, weekly and monthly subscription quotas for OpenCode Go and Go Plus. Connect with your Go API key or Console OAuth access token. Zen pay-as-you-go balance and local request history are excluded. | 2026-11-30 · macOS, fixture suite | 2026-11-30 · macOS Keychain denied access to the saved connection. A positive live reading requires user authorization. |
| Kiro | Local data | Saved Kiro IDE credit quota. Cached at its own timestamp for at most 15 minutes; refresh Kiro account dashboard to update it. No live request or credential refresh. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Qoder | Installed CLI | Account quotas from the installed Qoder CLI control protocol. No prompt is sent. Qoder manages its own login; install and sign in through Qoder first. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Meta Muse | Local data | Muse Code local session token records. Cache and reasoning fields are not added twice. Subscription quotas, billing and active account ownership are not inferred. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Command Code | API | Reported session/weekly caps and remaining credit-value units. No inferred monthly allowance. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Zcode | Local data | Token counts from the local Zcode SQLite databases. No account limits or network requests. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Cline | Local data | Request-level local history from Cline VS Code and legacy CLI. Deleted aggregates and current SDK-only sessions are excluded; no quota or billing inference. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Amp | API | Reported Agent/Orb allowance, free balance and individual credits. Renewal days are not exact reset times. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Zed | API | Personal Zed edit-prediction usage from its account API. This does not measure Agent tokens, model budgets or billing. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Perplexity | API | Experimental consumer query/research counts using a supplied account access token. No app/browser credential extraction or challenge bypass. API billing balance is excluded. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Microsoft Copilot | Dashboard link | Consumer Copilot tracking is unavailable. Microsoft 365 organization reports use different accounts and permissions; they are not a consumer quota. | 2026-11-30 · macOS, catalog | External link only |
| Duck.ai | Dashboard link | Duck.ai tracking is unavailable. Its settings show daily/weekly usage, but no authenticated quota contract has been verified. | 2026-11-30 · macOS, catalog | External link only |
| Vercel AI Gateway | API | Team USD credit balance and lifetime spend. No inferred percentage. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Fireworks | API | Rated billing costs for the last 30 UTC dates using a Fireworks API key and account ID. Not a credit balance or Fire Pass allowance. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Neuralwatt | API | USD credit balance and billing-period energy allowance. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Alibaba Cloud Coding Plan | API | Coding Plan request quotas using a supplied Model Studio console access token. Inference/API keys are not console sign-ins. No token renewal or browser credential reading. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Alibaba Coding Plan China | API | Coding Plan request quotas using a supplied Model Studio console access token. Inference/API keys are not console sign-ins. No token renewal or browser credential reading. | 2026-11-30 · macOS, fixture suite | No dated account check |
| BytePlus Coding Plan | Installed CLI | Personal and bound team-seat Coding Plan quotas from the installed BytePlus Ark CLI. The CLI manages its existing sign-in. No profile changes, login flow or inference. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Warp | API | Legacy Warp credit-account quota and user bonus credits. Dollar-billed accounts may not expose these fields. No dollar conversion. | 2026-11-30 · macOS, fixture suite | No dated account check |
| JetBrains AI | Local data | Saved AI Assistant quota from the most recently updated IDE. Cached values expire after 24 hours; separate IDE accounts are not combined. | 2026-11-30 · macOS, fixture suite | No dated account check |
| pi | Local data | Local Pi session token records, including cache warming and compaction. No account quota or billing inference. | 2026-11-30 · macOS, fixture suite | No dated account check |
| Xal | Local data | Token counts from the local Xal usage ledger. No account limits or network requests. | 2026-11-30 · macOS, fixture suite | No dated account check |

Historical core evidence is recorded in the [Windows QA report](windows-qa-2026-10-25.md) and installation records in [AGENTS.md](../AGENTS.md). See the [platform checklist](launch.md) for whole-app and installer coverage.
