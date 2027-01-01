import { num, plural } from '../runtime';

// Provider cards and details pages: usage meters, history, Codex and Claude account details, additional
// providers and menu-bar warnings. Cards are about 300 points wide; meter captions share one line with a
// reset countdown. Usage-window names such as "Session" and "Weekly" come from the native catalog.
export const provider = {
  insights: {
    today: "Today’s budget",
    detail: "Suggested share of your full limit for the rest of today. It updates with usage and spreads what’s left evenly until reset.",
    share: "Share card",
    limit: "Allowance",
    tokens: "Tokens",
    privacy: "Only the details shown here are saved. Nothing is posted.",
    save: "Save PNG",
    saved: "PNG saved",
    error: "Couldn’t create or save the image. Try again.",
  },
  dial: { activity: "Activity", models: "Models", weekly: "Weekly limit", options: (name: string) => `${name} options`, toggle: "Switch between used and remaining", today: "Tokens today" },
  health: { short: "Health", heading: "Connection health", attempt: "Last attempt", success: "Last successful reading", next: "Next check", refresh: "Refresh this connection" },
  meter: {
    critical: 'Very little allowance left',
    low: 'Low allowance',
    available: 'Allowance available',
    // Screen-reader name of a usage bar. label is a usage window such as "Weekly".
    label: (name: string, label: string, remaining: boolean, cached: boolean) => `${cached ? 'Cached ' : ''}${name} ${label} ${remaining ? 'remaining' : 'used'}`,
    // Full bar description. amount is "42% left"; reset is "Resets in 3d 4h"; hint is the other reset form
    // (a date or a countdown); pace is "80% used by reset".
    description: (amount: string, reset: string, hint: string | undefined, pace: string | undefined) => `${amount}. ${reset}${hint ? `. ${hint}` : ''}${pace ? `. At current pace: ${pace}` : ''}`,
    // Claude starts a usage window with its first request, so an unused window has no reset time yet.
    startsOnFirstUse: 'Starts on first use',
    // percent is formatted without the % sign, or ">200".
    usedByReset: (percent: string) => `${percent}% used by reset`,
    atCurrentPace: (pace: string) => `At current pace: ${pace}`,
    paceTitle: (elapsed: string) => `${elapsed}% of this window has elapsed. Assumes the average usage rate so far continues.`,
  },
  card: {
    // Overview card fold button. label is a provider name, optionally with an account label.
    toggle: (label: string, collapsed: boolean) => `${collapsed ? 'Expand' : 'Collapse'} ${label} overview card`,
    showFull: 'Show full card',
    compactRows: 'Keep meters in compact rows',
  },
  // A Claude card without live limits. tokens is a compact count such as "1.2K".
  local: {
    reading: 'Reading recorded Claude Code history…',
    empty: 'No recorded Claude Code activity found in this local profile yet.',
    tokensToday: (tokens: string) => `Local history only · ${tokens} tokens today`,
    todayNotRecorded: 'Local history only · today not recorded',
  },
  links: { status: 'Status', usageDashboard: 'Usage dashboard', pageFailed: 'The provider page could not be opened.', dashboardFailed: 'The provider dashboard could not be opened.' },
  subscriptionStatus: {
    label: 'Claude subscription status',
    heading: 'Subscription status unavailable',
    body: 'Local history cannot show whether your plan is active or paused. Check your Claude account in the Usage dashboard.',
  },
  limits: {
    reading: 'Reading limits…',
    unavailableOpen: 'Live allowances unavailable. Open this provider to see recorded device activity.',
    unavailable: 'Live allowances unavailable.',
    readingLabel: 'Reading live quotas',
    unavailableLabel: 'Live quotas unavailable',
    rateLimited: 'Rate limited',
    resetUnavailable: 'Reset unavailable',
    // duration is a compact countdown such as "4m".
    paused: (duration: string) => `Usage paused. Retrying in ${duration}.`,
    rateLimitedRequests: 'Usage requests are rate limited.',
    // name is a provider such as Codex.
    renewSignIn: (name: string) => `Renew your ${name} sign-in to see limits.`,
    tooLong: 'The usage lookup took too long. Try refreshing again.',
    retryRefresh: 'Live limits unavailable. Try refreshing.',
    connect: 'Connect',
    waiting: 'Waiting',
    // time is a clock time; retryIn is a compact countdown, present only while a retry is scheduled.
    cachedNotice: (time: string, limited: boolean, retryIn: string | undefined) => `${limited ? 'The provider is limiting usage checks. ' : ''}Last updated at ${time}${retryIn ? `. Retrying automatically in ${retryIn}` : limited ? '. Retrying automatically' : '. Refresh unavailable'}.`,
    more: (count: number) => `More limits (${num(count)})`,
    lastChecked: (time: string) => `Last checked ${time}`,
  },
  sample: {
    spending: (name: string) => `${name} sample spending`,
    trend: (name: string) => `${name} simulated spending over 14 days`,
    note: 'Illustrative · sample data',
  },
  usageTrend: 'Usage trend',
  tokenOnly: 'Connected with an account token. Subscription limits come from the provider; local history and sign-in files are not read.',
  cursorHistory: 'Cursor token history is not recorded locally. Only the monthly allowance is available.',
  history: {
    readingLocal: 'Reading recorded local usage…',
    unreadable: 'Recorded local history could not be read. Try refreshing.',
    noActivity: 'No recorded activity found in this local profile.',
    label: 'Recorded device activity',
    models: 'Model usage',
    noModels: 'No model activity recorded.',
    moreModels: (count: number) => plural(count, { one: `${num(count)} more model`, other: `${num(count)} more models` }),
    // A bar in the usage trend. range is an ISO date or "2026-10-01 – 2026-10-07".
    bar: (range: string, tokens: number, recorded: number, days: number) => `${range}: ${num(tokens)} tokens${recorded < days ? ` (${num(recorded)} of ${num(days)} days recorded)` : ''}`,
    barNotRecorded: (range: string) => `${range}: Not recorded`,
    // Screen-reader description of the trend chart. day is a short date such as "Oct 6".
    chartEmpty: (days: number) => `No token usage recorded in the last ${num(days)} days`,
    chartSince: (day: string, tokens: number, unrecorded: number) => `Recorded token usage since ${day}: ${num(tokens)} tokens; ${plural(unrecorded, { one: `${num(unrecorded)} earlier day`, other: `${num(unrecorded)} earlier days` })} not recorded`,
    chartOver: (days: number, tokens: number) => `Recorded token usage over ${num(days)} days: ${num(tokens)} tokens`,
    notRecorded: 'Not recorded',
    noRecords: 'No records',
    // tokens is a compact count such as "1.2K".
    tokens: (tokens: string) => `${tokens} tokens`,
    // A total with its estimated value, for example "~$1.23 · 1.2K tokens".
    withCost: (cost: string, text: string) => `~${cost} · ${text}`,
    recordedTokens: (tokens: number) => `${num(tokens)} recorded tokens`,
    recordedTokensValue: (tokens: number, value: string) => `${num(tokens)} recorded tokens; estimated API value ${value}`,
    unpricedModels: 'Unpriced models',
    ratesUpdated: (date: string) => `Rate table updated ${date}.`,
    excludesUnpriced: (tokens: number) => `Excludes ${num(tokens)} tokens from models without a known price.`,
    scanned: (time: string) => `Scanned ${time}.`,
    // A model's share of tokens. percent is formatted without the % sign, or "<0.1".
    share: (percent: string) => `${percent}%`,
    modelTokens: (tokens: number) => `${num(tokens)} tokens`,
    // The data note's summary line, joined with " · ".
    estimatedThisDevice: 'Est. API value · This device',
    recordedThisDevice: 'Recorded on this device',
    partial: 'Partial',
    // The data note. Sentences are shown in this order; some appear only for one provider.
    noteIntro: 'Local session logs across sign-ins in this profile. Other devices and unrecorded activity are excluded.',
    notePartial: 'Some logs could not be included.',
    noteUnrecorded: (days: number) => plural(days, { one: `${num(days)} day in this window has no local logs and is shown as not recorded, not as zero.`, other: `${num(days)} days in this window have no local logs and are shown as not recorded, not as zero.` }),
    claudeRetention: 'Claude Code keeps local transcripts for 30 days by default (cleanupPeriodDays), so older days are usually not recorded.',
    noteDollars: 'Dollar amounts estimate token value at standard global API rates; they are not subscription charges or bills.',
    noteCodexRates: 'Cached-input discounts and supported per-request long-context tiers are included; speed-tier multipliers and cache-write fees are excluded.',
    noteClaudeRates: 'Fast mode is valued at its published 2× rate on Fable 5.2, Mythos 5.2, Opus 5.5, Opus 5 and Opus 4.8.',
    noteExcluded: 'Tool fees, regional premiums, historical prices and discounts are excluded.',
    noteCacheWrites: 'Cache writes use their logged duration or five minutes if unspecified.',
    noteUnpriced: 'Tokens from models without a known price are left out of dollar amounts.',
  },
  codex: {
    label: 'Codex subscription details',
    cachedLabel: 'Cached Codex subscription details',
    details: 'Subscription details',
    cachedDetails: 'Cached subscription details',
    unavailableSuffix: ' · unavailable',
    unlimited: 'Unlimited',
    // balance may have up to two decimals.
    credits: (balance: number) => plural(balance, { one: `${num(balance, { maximumFractionDigits: 2 })} credit`, other: `${num(balance, { maximumFractionDigits: 2 })} credits` }),
    noCredits: 'No credits available',
    balanceUnknown: 'Available · balance unknown',
    includedUsage: 'Included usage',
    available: 'Available',
    notAvailable: 'Not available',
    resets: 'Rate-limit resets',
    resetsAvailable: (count: number) => `${num(count)} available`,
    creditsHeading: 'Credits',
    plan: 'Plan',
    connection: 'Connection',
    accountToken: 'Account token',
    localSignIn: 'Local Codex sign-in',
    cachedAt: 'Cached at',
    updated: 'Updated',
    note: 'Included usage, credits and resets come from Codex. Billing charges and renewal dates are not provided. Token history covers this device. Sessions explicitly marked with another model provider are excluded. Older logs without provider metadata are device usage, not verified subscription billing.',
  },
  claudeExtra: {
    label: 'Claude extra usage',
    heading: 'Extra usage',
    spent: 'Spent',
    monthlyLimit: 'Monthly limit',
    notReported: 'Not reported',
    note: (amountMissing: boolean) => `Provider-reported account extra usage. Separate from token-value Costs.${amountMissing ? ' Currency or unit information is unavailable; no amount has been inferred.' : ''}`,
  },
  exports: {
    heading: 'History and exports',
    window: 'Recorded history window',
    csv: 'Export CSV',
    json: 'Export JSON',
    cancelled: 'Export cancelled.',
    created: 'Export created. Keep it private if it contains personal information.',
    failed: 'Export could not be saved. Please try again.',
    csvNeedsHistory: (cursor: boolean) => `CSV export needs recorded token history from Claude Code or Codex.${cursor ? ' Cursor token history is not recorded locally, so Cursor appears only in the JSON export with its monthly allowance.' : ''}`,
    about: 'All features are free for personal use. History uses recorded local logs; days without logs are marked as not recorded rather than zero. CSV contains daily token activity with a recorded column. JSON also includes coverage dates and available quota snapshots. Exports include profile labels, but no credentials or local paths.',
  },
  additional: {
    expired: "The cached reading has expired.",
    // name is a provider such as DeepSeek.
    usage: (name: string) => `${name} usage`,
    reading: (name: string) => `Reading ${name} usage…`,
    cached: (time: string) => `Cached usage from ${time}.`,
    amounts: (name: string) => `${name} reported amounts`,
    keychain: 'macOS Keychain needs permission to read this saved connection.',
    unlock: 'Unlock',
    reported: (name: string, time: string) => `Reported by ${name} · ${time}. Balances and credits are separate from local token-value estimates.`,
  },
  // Menu-bar tooltip warnings, shown as "Codex: usage lookup failed; …". label is a usage window.
  warnings: {
    named: (name: string, reason: string) => `${name}: ${reason}`,
    usageFailed: 'usage lookup failed',
    historyFailed: 'history lookup failed',
    exhausted: (label: string) => `${label} exhausted`,
    providerWarning: 'provider reported a warning',
    cached: 'cached usage',
    future: 'usage timestamp is in the future',
    outOfDate: 'usage is out of date',
    resetDue: (label: string) => `${label} reset is due`,
  },
  discoveryFailed: 'Local connections could not be checked. Use Refresh to try again.',
};
