<p align="center">
  <a href="https://meterluma.com/"><img src="docs/assets/meterluma.png" width="100%" alt="MeterLuma for Mac and Windows. A sample Codex account has 78% of its weekly limit left and resets in 5 days and 1 hour."></a>
</p>

<p align="center">
  <a href="#availability"><strong>Download</strong></a> &nbsp;·&nbsp;
  <a href="https://meterluma.com/">Try the interactive preview</a> &nbsp;·&nbsp;
  <a href="https://www.youtube.com/shorts/WP2Oc9mRChs">Watch the 0.2.0 demo</a> &nbsp;·&nbsp;
  <a href="skills/">Agent skill</a> &nbsp;·&nbsp;
  <a href="#supported-providers">Providers</a> &nbsp;·&nbsp;
  <a href="#privacy">Privacy</a>
</p>

**MeterLuma** shows how much usage you have left in Codex, Claude Code and Cursor right in your Mac menu bar or Windows system tray. Click the percentage to see when your limits reset, compare accounts and explore token usage by model.

## Availability

**MeterLuma 0.2.0** is free for personal use. Both installers are **unsigned**. [Verify your download](https://meterluma.com/setup/) with the [published checksums](https://downloads.meterluma.com/0.2.0/SHA256SUMS.txt) before opening it.

| Platform | Download | First launch |
| --- | --- | --- |
| macOS 13+ · Apple silicon and Intel | [Universal DMG](https://downloads.meterluma.com/0.2.0/MeterLuma_0.2.0_universal.dmg) | Drag MeterLuma into Applications and open it. If macOS blocks it, go to **System Settings → Privacy & Security → Open Anyway**. |
| Windows 10 and 11 · x64 | [Windows installer](https://downloads.meterluma.com/0.2.0/MeterLuma_0.2.0_x64-setup.exe) | If SmartScreen appears, choose **More info → Run anyway**. The installer adds WebView2 if needed. |

Prefer [Homebrew](https://github.com/MeterLuma/homebrew-tap) on Mac? The same unsigned build and first-launch steps apply.

```sh
brew install --cask meterluma/tap/meterluma
```

You can also find the installers on [GitHub Releases](https://github.com/youssefrigale/MeterLuma/releases/latest). MeterLuma verifies updates with the project's signing key and asks before installing.

## First steps

1. **Connect an account.** Review the connection notice, then open **Connections** to choose a local profile. You can use your existing sign-in without creating a MeterLuma account.
2. **Choose a reading.** Select a provider from the top-left menu. Click the dial to switch between the amount left and the amount used. Your saved preference stays the same.
3. **Keep it visible.** On Mac, pin a quota window or choose up to five providers under **Settings → Menu bar providers**. On Windows, show both tray entries and place the provider icon immediately to the left of **MeterLuma %**. If the slots are separated or the taskbar auto-hides, only the icon appears.

## Features

<p align="center">
  <img src="docs/assets/overview-dark.png" width="350" alt="Overview showing Claude session and weekly limits, Codex weekly usage and Cursor monthly usage">
  <br><sub>Three accounts in Overview, shown with sample data.</sub>
</p>

- **Plan around resets.** Overview highlights accounts with 25% or less remaining. In **Settings → Tools → Custom usage alerts**, choose a provider, a quota window and a threshold. For example, set **Codex · Weekly · 20% left** and select **Add alert**. Enable desktop notifications and custom thresholds to see the latest percentage and time until reset while you work.
- **Preview a notification.** Go to **Settings → Tools → Desktop notifications → Send test notification**. You’ll see a labeled Codex example with 20% left. You can try it without connecting an account or turning on automatic alerts. [Notification guide](https://meterluma.com/setup/#test-notification) · [Watch the 20% alert demo](https://www.youtube.com/shorts/3qTLby6LNoQ)
- **Compare models.** Review 30, 90 or 365 days of recorded Claude Code and Codex activity. Export usage as CSV or JSON.
- **Keep profiles separate.** Name each profile and select its logo in Overview to open that account.
- **Customize the panel.** Choose a light or dark theme, reset-time format and refresh interval. The interface supports English, French, Arabic, Spanish, Japanese, Brazilian Portuguese and German. Dates and currency follow your language and region.

### New in 0.2.0

See how to plan today’s usage, explore the weekly heatmap and save a shareable card. Watch the 21-second demo on [YouTube](https://www.youtube.com/shorts/WP2Oc9mRChs) or [X](https://x.com/meterluma/status/2139122301228474409).

- **Today’s budget** appears below a live weekly or monthly dial with a known reset time. It spreads the remaining allowance evenly over the time until reset and shows the share for the rest of your local day. If you have 60% left, 60 hours until reset and 12 hours until midnight, the suggestion is 12% of your full limit. Select the budget for an explanation.
- **Recap** shows the last seven local dates for a Codex or Claude profile with recorded history. See the token total, busiest date and most-used model by token count. A percentage compares the two most recent seven-day periods when both are complete and the earlier total is above zero. Today is still in progress.
- **Explore the heatmap.** Select a date to see its exact token count. Brighter gold means more activity. Stripes mark dates before recorded history began. Use the arrow keys to move by day or week, Page Up and Page Down to jump six weeks, and Home or End to reach the first or last date.
- **Share card** opens a preview on a supported provider’s detail page. Choose **Allowance** or **Tokens** when both are available, then **Save PNG**. The token chart needs seven consecutive days of recorded history ending today. A cached quota cannot be used for an allowance card.

## MeterLuma skill for Codex and Claude Code

Ask **“Will my Codex allowance last until the weekly reset?”** Compare remaining percentages and reset times from a MeterLuma JSON export, read saved Claude or Cursor limits, or request a live check through the signed-in Codex CLI.

Install the skill for both agents in Terminal or PowerShell with [Node.js 22+](https://nodejs.org/en/download).

```sh
npx https://meterluma.com/skill/1.0.0.tgz both
```

[Choose one agent](https://meterluma.com/skill/#install) · [Install instructions](skills/) · [Inspect the installer](skills/install.mjs)

Use `$meterluma` in Codex or `/meterluma` in Claude Code. The helper runs locally with Node.js 22 or newer. The agent receives the summary, which can reach its AI provider. Keep the raw export private.

## Supported providers

| Provider | What you can check | How to connect |
| --- | --- | --- |
| **Codex** | Subscription limits, reset times and local token history | Sign in to the Codex CLI. |
| **Claude Code** | Local token history, plus optional live session and weekly limits | Select a local profile. For quotas, choose **Enable live Claude usage** in Connections. |
| **Cursor** | Monthly allowance from an unofficial endpoint that may change | Use a signed-in Cursor desktop profile. |

<details>
<summary><strong>42 more integrations and how to connect them</strong></summary>

These integrations are opt-in. Available data depends on the provider and your connection.

| Provider | Data available | Connection |
| --- | --- | --- |
| **DeepSeek** | API credit balance, including USD and CNY balances. | API key |
| **OpenRouter** | Reported key spending and account credit balance when your key permits it. | API key |
| **ElevenLabs** | Monthly character allowance and reported subscription tier. | API key |
| **Synthetic** | Current subscription request allowance and renewal time. | API key |
| **Venice** | Reported USD and DIEM balances. DIEM is not treated as dollars. | API key |
| **CrofAI** | Available requests and credits reported by the usage API. | API key |
| **Nous Portal** | Reported balance, monthly cap and subscription credits. | API key or account access token |
| **Pioneer** | Reported billing usage and remaining free credits. | API key |
| **Antigravity** | Production Cloud Code quota summary using a supplied Google OAuth access token. Shared and Argon pools stay separate. No local port discovery or token renewal. | Antigravity OAuth access token |
| **Gemini CLI** | Gemini Code Assist model quotas for a supplied OAuth access token and Cloud project. No project onboarding or credential renewal. | Gemini OAuth access token |
| **GitHub Copilot** | Personal AI Credits quota when the account exposes it. Organization billing is excluded. | GitHub OAuth access token |
| **Windsurf** | Reported daily/weekly remaining quotas and extra balance. No credential renewal. | Existing companion app API key |
| **Devin** | Reported daily/weekly remaining quotas and extra balance. No credential renewal. | Existing companion app API key |
| **Factory Droid** | Default-organization Standard and Droid Core windows plus extra balance. Explicit short-lived access token; no credential renewal or encrypted login discovery. | Factory access token |
| **Factory Droid Europe** | Default-organization Standard and Droid Core windows plus extra balance. Explicit short-lived access token; no credential renewal or encrypted login discovery. EU endpoint only. | Factory access token |
| **Grok** | Grok CLI shared weekly pool. No OAuth refresh or credential writes. | Grok CLI account access token |
| **Kimi Code** | Counter-based session and weekly usage. No credential refresh. | API key or account access token |
| **MiniMax** | Reported session and weekly Token Plan quota percentages. | API key |
| **MiniMax China** | Mainland China Token Plan quota. Uses a separate regional key. | API key |
| **Z.ai** | GLM Coding Plan session, weekly and web-search quotas. | API key |
| **Z.ai China (BigModel)** | China-region GLM Coding Plan quotas. Its key is never tried against the international endpoint. | BigModel API key |
| **Ollama Cloud** | Ollama Cloud monthly included and purchased credits, or legacy session/weekly limits. Uses your Cloud API key; local models are excluded. | Ollama Cloud API key |
| **OpenCode Go / Go Plus** | Session, weekly and monthly subscription quotas for OpenCode Go and Go Plus. Connect with your Go API key or Console OAuth access token. Zen pay-as-you-go balance and local request history are excluded. | Go API key or Console OAuth access token |
| **Kiro** | Saved Kiro IDE credit quota. Cached at its own timestamp for at most 15 minutes; refresh Kiro account dashboard to update it. No live request or credential refresh. | No key required |
| **Qoder** | Account quotas from the installed Qoder CLI control protocol. No prompt is sent. Qoder manages its own login; install and sign in through Qoder first. | Uses installed Qoder CLI |
| **Meta Muse** | Muse Code local session token records. Cache and reasoning fields are not added twice. Subscription quotas, billing and active account ownership are not inferred. | No key required |
| **Command Code** | Reported session/weekly caps and remaining credit-value units. No inferred monthly allowance. | Command Code API key |
| **Zcode** | Token counts from the local Zcode SQLite databases. No account limits or network requests. | No key required |
| **Cline** | Request-level local history from Cline VS Code and legacy CLI. Deleted aggregates and current SDK-only sessions are excluded; no quota or billing inference. | No key required |
| **Amp** | Reported Agent/Orb allowance, free balance and individual credits. Renewal days are not exact reset times. | Amp API key |
| **Zed** | Personal Zed edit-prediction usage from its account API. This does not measure Agent tokens, model budgets or billing. | Zed access token |
| **Perplexity** | Experimental consumer query/research counts using a supplied account access token. No app/browser credential extraction or challenge bypass. API billing balance is excluded. | Perplexity account access token |
| **Vercel AI Gateway** | Team USD credit balance and lifetime spend. No inferred percentage. | AI Gateway API key |
| **Fireworks** | Rated billing costs for the last 30 UTC dates using a Fireworks API key and account ID. Not a credit balance or Fire Pass allowance. | Fireworks API key |
| **Neuralwatt** | USD credit balance and billing-period energy allowance. | API key |
| **Alibaba Cloud Coding Plan** | Coding Plan request quotas using a supplied Model Studio console access token. Inference/API keys are not console sign-ins. No token renewal or browser credential reading. | Model Studio console access token |
| **Alibaba Coding Plan China** | Coding Plan request quotas using a supplied Model Studio console access token. Inference/API keys are not console sign-ins. No token renewal or browser credential reading. | Model Studio console access token |
| **BytePlus Coding Plan** | Personal and bound team-seat Coding Plan quotas from the installed BytePlus Ark CLI. The CLI manages its existing sign-in. No profile changes, login flow or inference. | Uses installed BytePlus Ark CLI |
| **Warp** | Legacy Warp credit-account quota and user bonus credits. Dollar-billed accounts may not expose these fields. No dollar conversion. | Warp access token |
| **JetBrains AI** | Saved AI Assistant quota from the most recently updated IDE. Cached values expire after 24 hours; separate IDE accounts are not combined. | No key required |
| **pi** | Local Pi session token records, including cache warming and compaction. No account quota or billing inference. | No key required |
| **Xal** | Token counts from the local Xal usage ledger. No account limits or network requests. | No key required |

Microsoft Copilot and Duck.ai are under research. Neither is available as a connection.

</details>

### Reading the numbers

- **Cached** readings keep their original fetch time. Providers may temporarily limit requests or stop returning a value.
- **Not recorded** means the selected profile has no local logs for that day. History and saved plan names cannot confirm whether a subscription is active.
- **Estimated API value** uses the bundled price table to value recorded tokens. Check your provider for actual charges.

## Privacy

MeterLuma has no analytics, advertising, publisher account service or cloud sync. Recorded usage and conversation content are not uploaded to a MeterLuma server.

- Local logs are processed on your device for usage metadata.
- Provider requests run in the native app. Credentials are sent only to the relevant provider endpoint or handled by its installed CLI.
- A signed provider list from downloads.meterluma.com can fix an additional provider's request address on its own official host between releases. It never changes where credentials are sent.
- Optional account tokens use macOS Keychain or Windows account-bound DPAPI storage.
- Exports omit credentials, profile directory paths and conversation content.
- Disconnecting in MeterLuma does not sign you out of the provider or delete its original logs.

Read the full [privacy information](PRIVACY.md) before connecting a provider. Keep tokens and unredacted usage exports out of issues and screenshots.

## Documentation

| I want to… | Start here |
| --- | --- |
| Install or update MeterLuma | [Setup guide](https://meterluma.com/setup/) · [Changelog](CHANGELOG.md) |
| Build or test the app | [Developer guide](docs/development.md) · [Beta testing](docs/beta-testing.md) |
| Check release and provider coverage | [Release process](docs/release-process.md) · [Launch checklist](docs/launch.md) · [Provider verification](docs/provider-verification.md) |
| Review licenses | [Personal use license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt) |

[Report a bug](https://github.com/youssefrigale/MeterLuma/issues) with your operating system, app version and steps to reproduce it. Help and diagnostics show a build fingerprint you can include. Keep credentials and private account details out of public reports.

## License and attribution

MeterLuma is **source available**, under the [MeterLuma Personal Use License 1.1](LICENSE). Personal, noncommercial use and private modification are permitted. Commercial use, sale and redistribution require separate permission. Making the repository public does not change those terms.

Third-party components retain their own licenses. Provider names and logos belong to their respective owners and identify those services only. MeterLuma is independent and is not affiliated with or endorsed by these providers.
