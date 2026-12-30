// The panel frame: navigation, page titles, footer, Costs and About pages, options menu and dialogs.
// The panel is 360 points wide; keep button and tab labels short.
export const panel = {
  label: 'MeterLuma usage panel',
  navigation: 'Panel navigation',
  content: 'Panel content',
  // name is a provider such as Codex.
  providerDetails: (name: string) => `${name} details`,
  pages: { overview: 'Overview', costs: 'Costs', cost: 'Cost', connections: 'Connections', settings: 'Settings', help: 'Help', about: 'About MeterLuma' },
  demo: 'Demo',
  plan: { localHistory: 'Local history', cachedQuotas: 'Last known usage', reading: 'Reading…', rateLimited: 'Rate limited', signIn: 'Sign in', unavailable: 'Unavailable' },
  refreshUsage: 'Refresh usage',
  // Footer tooltip. time is a clock time such as "3:40 PM".
  status: {
    sampleDataOnly: 'Sample data only',
    scanned: (time: string) => `Scanned ${time}`,
    recordedLocalHistory: 'Recorded local history',
    cachedFrom: (time: string) => `Cached from ${time}`,
    fetched: (time: string) => `Fetched ${time}`,
    updated: (time: string) => `Updated ${time}`,
    usageRateLimited: 'Usage rate limited',
    connectToRefresh: 'Connect to refresh',
    // duration is a compact countdown such as "4m".
    withRetry: (status: string, duration: string) => `${status}. Usage retry in ${duration}`,
  },
  // The menu-bar tooltip. Kept short: Windows shows at most 127 characters.
  tray: {
    // label is a usage window such as "Weekly"; percent is formatted without the % sign.
    limit: (provider: string, label: string, percent: string) => `${provider} ${label} ${percent}% left`,
    demoPrefix: 'Demo · ',
    recordedLocalHistory: 'Recorded local history',
    readingUsage: 'Reading usage…',
    chooseProviders: 'Choose your providers in Settings',
    usageUnavailable: 'Usage unavailable',
  },
  messages: {
    menuBarFailed: 'The menu-bar usage could not be updated.',
    settingsNotSaved: 'Your settings could not be saved on this device.',
    preferencesReset: 'Preferences reset. Connections, alerts and consent were kept.',
    repositoryFailed: 'The repository could not be opened.',
    quitFailed: 'MeterLuma could not quit.',
  },
  overview: { lowAllowances: 'Low allowances', otherAccounts: (count: string) => `Other accounts (${count})`, empty: 'Keep your allowances in view.', chooseProviders: 'Choose providers', sampleSpendToday: 'Sample spend today' },
  localAccount: 'Local account',
  defaultProfile: 'Default profile',
  notConnected: 'This provider is not connected.',
  connectionOptions: 'Connection options',
  checkingLocal: 'Checking local connections...',
  // name is a provider, optionally followed by an account label.
  readingProvider: (name: string) => `Reading ${name}…`,
  costs: {
    label: 'Provider costs',
    ranges: 'Cost date range',
    today: 'Today',
    yesterday: 'Yesterday',
    days30: '30 Days',
    // range is one of the three range names above; amount is formatted money.
    simulatedTotal: (range: string, amount: string) => `${range} simulated costs: ${amount}`,
    estimatedTotal: (range: string, amount: string) => `${range} estimated API value: ${amount}`,
    sampleSpending: 'Sample spending',
    estimatedValue: 'Estimated API value',
    pricedOnly: 'Total includes priced providers only.',
    noPricedUsage: 'No priced usage in this period.',
    illustrative: 'Illustrative sample data',
    fromTokens: 'From recorded token usage',
    previewEmpty: 'Enable a provider to preview costs.',
    noValueYet: 'No estimated API value yet',
    needsPrices: 'API estimates need recorded token usage with known model prices.',
    byProvider: 'By provider',
    // A provider row's status and note when it has no price. tokens is a compact count such as "1.2M".
    priced: 'Priced',
    notPriced: 'Not priced',
    recordedTokens: (tokens: string) => `${tokens} recorded tokens`,
    readingUsage: 'Reading recorded usage…',
    historyUnreadable: 'Recorded local history could not be read. Try refreshing.',
    noHistory: 'No recorded token history for this period.',
    sampleDisclaimer: 'Simulated spending in USD. These are not your bills.',
    disclaimer: 'Recorded tokens at standard API rates. Not a bill or subscription charge.',
    additionalNote: 'Additional providers’ reported balances and spending appear in their provider details and are excluded from this local token-value estimate.',
    // since is a phrase such as "Since Oct 12".
    earlierDays: (since: string) => `${since}: earlier days have no local logs. `,
    // tokens is a formatted count.
    excludesUnpriced: (tokens: string) => `Excludes ${tokens} tokens from models without a known price.`,
  },
  help: {
    titleLine1: 'All your AI usage,',
    titleLine2: 'one glance.',
    lede: 'MeterLuma keeps your plan limits, reset times and recorded token history close while you work.',
    connectHeading: 'Connect your accounts',
    connectBody: "Codex quotas come from its official CLI. Cursor's monthly allowance uses your local Cursor sign-in with an unofficial endpoint. Claude shows recorded token history, with optional session and weekly limits after you enable live Claude usage in Connections.",
    manageConnections: 'Manage connections',
    versionLine: (version: string, development: boolean) => `MeterLuma v${version}${development ? ' · development build' : ''}. Free for personal, noncommercial use only. Selling and redistribution are prohibited.`,
    viewLicense: 'View license',
    resetPreferences: 'Reset preferences',
  },
  footer: {
    options: (version: string) => `MeterLuma ${version} options`,
    optionsTitle: 'MeterLuma options',
    // minutes is a whole number.
    nextUpdate: (minutes: number) => `Next update in ${minutes}m`,
    nextUpdateLabel: (minutes: number) => `Next update in ${minutes}m, refresh now`,
    updateTitle: (hint: string) => `${hint}. Click to refresh now.`,
  },
  menu: { label: 'Options', refreshNow: 'Refresh now', github: 'GitHub', quit: 'Quit MeterLuma' },
  license: {
    title: 'Free for personal use.',
    intro: 'Personal, noncommercial use only. Selling and redistribution are prohibited. Third-party components retain their own licenses.',
  },
  reset: {
    title: 'Reset preferences?',
    intro: 'Theme, display, time format, refresh interval, provider order and history window return to their defaults. Your connections, local accounts, usage alerts, notification choices, language and license acceptance are kept.',
    confirm: 'Reset preferences',
  },
};
