import { num, plural } from '../runtime';

// Connections page, provider connection dialogs, account tokens, local accounts, Keychain access, the
// consent dialog and shared dialog chrome. The panel is 360 points wide; keep button labels short.
// name is always a provider or product name such as Codex or DeepSeek, which stays untranslated.
export const connections = {
  resumeConnection: "Resume connection",
  verifyingConnection: "Verifying saved connection",
  switchToProfile: "Use profile and remove token",
  activateProfile: "Activate profile",
  localUnavailable: "No local profile was found. Your account token is still selected.",
  finishRemoval: "Finish removing saved key",
  searchProviders: "Search providers",
  filterProviders: "Filter providers",
  noMatchingProviders: "No matching providers.",
  providerFilters: { all: "All", connected: "Connected", attention: "Needs attention", api: "API", local: "Local files", cli: "CLI" },
  connect: 'Connect',
  disconnect: 'Disconnect',
  connectProvider: (name: string) => `Connect ${name}`,
  disconnectProvider: (name: string) => `Disconnect ${name}`,
  disconnecting: 'Disconnecting…',
  // Form field for a name the person gives a connection, for example "Work".
  accountLabel: 'Account label',
  // Shown after a provider name for a connection made with a pasted token, for example "Codex · Account token".
  accountTokenLabel: 'Account token',
  // Claude, Codex and Cursor rows on the Connections page.
  core: {
    intro: 'Use existing local sign-ins. Refresh after signing in.',
    previewIntro: 'Sample data preview. Live connections need the desktop app.',
    listLabel: 'Core providers',
    descriptions: {
      claude: 'Recorded token history from local Claude Code logs · no quotas',
      codex: 'Official CLI quotas & recorded activity',
      cursor: 'Monthly allowance',
    },
    claudeLiveDescription: 'Session and weekly limits · recorded local history',
    // Connection dialog: one line under the title.
    connectIntro: {
      claude: 'Use the Claude Code profile on this device.',
      codex: 'Use the Codex CLI installed on this device.',
      cursor: 'Use your existing Cursor desktop sign-in on this device.',
    },
    // Connection dialog: how the connection works. The Claude text follows a sentence saying MeterLuma reads
    // token counts from Claude Code's local logs.
    connectDetail: {
      claude: 'Claude quotas are not shown. Days older than Claude Code keeps its logs (30 days by default) are marked as not recorded.',
      codex: 'MeterLuma asks the installed official Codex CLI app-server for your limits and reads recorded token counts from local Codex session logs. No token is copied into settings or sent to MeterLuma servers.',
      cursor: 'MeterLuma reads your existing Cursor sign-in in the native process and sends it only to Cursor to fetch your monthly allowance. No token is copied into settings or sent to MeterLuma servers. Saved readings show when they were last updated.',
    },
    // A row's status line under the provider name.
    state: {
      sampleEnabled: 'Sample data enabled',
      notConnected: 'Not connected',
      localAccountsConnected: (count: number) => plural(count, { one: `${num(count)} local account connected`, other: `${num(count)} local accounts connected` }),
      localHistory: 'Connected · local history',
      readingLocalHistory: 'Reading local history…',
      localProfile: 'Local profile selected',
      rateLimitedCached: 'Last known usage · Checks limited',
      cachedQuotas: 'Last known usage',
      connectedWithToken: 'Connected with account token',
      connected: 'Connected',
      readingLimits: 'Reading subscription limits...',
      tokenNeedsAttention: 'Account token needs attention',
      tokenSelected: 'Account token selected',
      localProfileRateLimited: 'Local profile selected · rate limited',
    },
    replaceToken: 'Replace token',
    replaceTokenLabel: (name: string) => `Replace ${name} token`,
    removeTokenFailed: 'The saved token could not be removed. Try disconnecting again.',
    aboutSummary: 'About connections',
    aboutBody: 'MeterLuma automatically finds local Claude Code history and existing Codex and Cursor connections on this computer. No separate login or pasted token is needed. After signing in to a provider app, use Refresh here.',
    aboutPreview: 'This browser preview uses sample data. Live connections run in the Mac and Windows desktop app.',
    demoNote: 'Demo mode does not read provider credentials or make usage requests.',
    // Followed by one of the two Claude sentences below.
    signInsNote: 'Existing sign-ins stay in their provider apps. Disconnecting here stops automatic detection for that provider without signing you out.',
    claudeLiveNote: 'Claude live usage uses your existing Claude Code login to contact Anthropic. Recorded history stays on this device.',
    claudeLocalNote: 'Claude reads local history only until you enable live usage.',
    // Connection dialog in the browser preview, which cannot read local sign-ins.
    desktopTitle: 'Connect in the desktop app.',
    desktopIntro: 'Live account connections need the MeterLuma desktop app. This browser preview does not access your local sign-ins.',
    previewNote: 'You can explore the interface using labeled sample data. No provider tokens are requested here.',
    useLocalProfile: 'Use local profile',
    exploreSample: 'Explore sample data',
    advancedToken: 'Advanced: use an account token instead',
  },
  // Advanced connection with a pasted account access token (Codex and Cursor).
  token: {
    intro: (name: string) => `Fetch ${name} subscription limits with your account access token. This connection does not read local logs or provider sign-in files. Existing local profiles for this provider are paused.`,
    accessToken: 'Account access token',
    accountId: 'ChatGPT account ID (optional)',
    accountIdPlaceholder: 'Detected from the access token when available',
    // One of these two is followed by the unsupported sentence below.
    codexNote: 'Use a ChatGPT OAuth access token. The official Codex CLI must be installed; it runs in a separate temporary profile with your supplied token.',
    cursorNote: 'Use a Cursor access token. The monthly-allowance endpoint is unofficial and can change.',
    unsupported: 'API keys, refresh tokens and browser cookies are not supported. Replace the access token here when it expires.',
    storage: 'Saved with Windows account encryption or macOS Keychain. The token is never saved in preferences, logs or exports. Disconnecting removes the saved token.',
    failed: 'The token could not be connected. Try again.',
    checking: 'Checking token…',
    submit: 'Connect with token',
  },
  // "More providers" on the Connections page: providers connected one by one with their own key.
  additional: {
    summary: 'More providers',
    intro: 'Connect a provider individually. Each key is kept in native secure storage and sent only to that provider’s listed usage endpoints.',
    listLabel: 'Additional providers',
    readingUsage: 'Reading usage…',
    needsAttention: 'Needs attention',
    replaceKey: 'Replace key',
    replaceKeyLabel: (name: string) => `Replace ${name} key`,
    otherSummary: 'Other requested providers',
    otherIntro: 'Tracking is unavailable for these providers. You can open their account page; no credential is collected and no quota is invented.',
    otherListLabel: 'Providers without usage tracking',
    trackingUnavailable: 'Tracking unavailable',
    openDashboard: (name: string) => `Open ${name} dashboard`,
    openDashboardTitle: 'Open dashboard · tracking unavailable',
    removeFailed: 'The provider credential could not be removed. Try disconnecting again.',
    dashboardFailed: 'The provider dashboard could not be opened.',
    connectFailed: 'This provider could not be connected.',
    // What the connection does, by how the provider is read.
    localAccess: 'Read local usage metadata only. No credentials are read and no network requests are made.',
    cliAccess: (name: string) => `Start the installed ${name} CLI and request account usage only. No model prompt is sent. The CLI manages its existing sign-in and local state. MeterLuma does not start login, approve interactive actions or change its profile.`,
    // hosts is a comma-separated list of web addresses such as "api.deepseek.com".
    apiAccess: (hosts: string) => `Read-only usage requests go to ${hosts}. MeterLuma does not run inference, purchase credits or refresh another app’s credentials.`,
    acknowledge: 'Allow this provider’s read-only usage connection.',
    localStorage: 'Local metadata does not establish live account or billing status. Disconnect stops reads and preserves the original files.',
    cliStorage: 'No credential is saved by MeterLuma. Disconnect stops the usage reader and keeps your CLI sign-in.',
    apiStorage: 'Only a successful connection is saved, using macOS Keychain or Windows account encryption. Keys never enter preferences or exports. Disconnect removes the saved key.',
    checking: 'Checking provider…',
  },
  // "Multiple local accounts": extra provider profiles in their own folders.
  profiles: {
    summary: 'Multiple local accounts',
    added: (count: number) => `${num(count)} added`,
    intro: 'Connect separate, existing local profiles for your own accounts. Each profile needs its own directory under your home folder. No tokens are copied. Labels do not prove which account created a log; history includes all sign-ins recorded in that directory.',
    // Keep folder variable names (CODEX_HOME, CLAUDE_CONFIG_DIR) and file paths exactly as written.
    folders: 'Codex: the CODEX_HOME folder containing auth.json or sessions. Claude: the CLAUDE_CONFIG_DIR folder containing projects; enabling live Claude usage also reads that profile’s .credentials.json. Cursor: the app-data folder containing User/globalStorage/state.vscdb.',
    desktopOnly: 'Add local accounts in the desktop app. Browser preview cannot read local profiles.',
    duplicate: 'This local profile is already connected.',
    failed: 'This local profile could not be connected.',
    provider: 'Provider',
    labelPlaceholder: 'Personal account',
    directory: 'Local profile directory',
    directoryPlaceholder: 'Absolute path to your local profile',
    checking: 'Checking profile…',
    add: 'Add local account',
    // Appended to "Work · Codex" in the account list.
    paused: ' (paused)',
    pausedForToken: ' (paused for token connection)',
    remove: 'Remove',
    // label is the account label the person chose.
    removeLabel: (label: string) => `Remove ${label}`,
  },
  // macOS Keychain permission for a saved connection.
  keychain: {
    unlockSaved: 'Unlock saved connection',
    unlockLabel: (name: string) => `Unlock ${name} saved connection`,
    title: (name: string) => `Unlock ${name} connection`,
    intro: (name: string) => `macOS needs your permission to read the ${name} credential saved by MeterLuma.`,
    continueNote: 'Continue to the macOS Keychain dialog. Your Mac password stays with macOS. Automatic refresh waits quietly when access is locked.',
    // "Always Allow" and "Allow" are macOS Keychain buttons: use the names macOS shows in this language.
    allowNote: 'If macOS offers Always Allow, that lets this app read the saved credential during future refreshes. Allow grants a single read.',
    denied: 'Keychain access was not granted. Your saved connection is unchanged.',
    waiting: 'Waiting for Keychain…',
    continue: 'Continue to Keychain',
  },
  // Optional live Claude limits, enabled from the Claude row.
  claudeAccess: {
    historyOnly: 'Use history only',
    enable: 'Enable live Claude usage',
    intro: 'Read session and weekly limits using your existing Claude Code sign-in.',
    note: 'The usage endpoint may change. Plan labels come from the saved login and do not establish billing status. Local history stays available if live limits cannot be read.',
    confirm: 'Enable live usage',
  },
  // LEGAL: the license and privacy consent. Translations of this section are convenience translations pending
  // legal review; the English license and privacy files remain the governing text.
  legal: {
    title: 'Before you connect',
    intro: 'MeterLuma is free for personal, noncommercial use only. Selling and redistribution are prohibited. After you continue, MeterLuma automatically finds local Claude Code history and existing Codex and Cursor connections. Read the license and privacy information first.',
    agreement: 'I agree to the personal-use license and have read the privacy information.',
    agree: 'Agree and continue',
    quit: 'Quit',
    quitFailed: 'Quit MeterLuma using the tray menu.',
    fullLicense: 'Read the full license',
    privacy: 'Privacy and local data',
    notices: 'Third-party licenses and source links',
    noticesFailed: 'Notices could not be loaded. See THIRD_PARTY_NOTICES.txt supplied with the application.',
    loadingNotices: 'Loading notices…',
    noticesLabel: 'Third-party notices',
    kilobytes: (count: number) => `${num(count)} KB`,
    // shown and total are sizes such as "200 KB".
    showing: (shown: string, total: string) => `Showing ${shown} of ${total}`,
    showMore: 'Show more',
  },
  closeDialog: 'Close dialog',
  // Shown in place of the panel if it fails to render.
  renderError: {
    title: 'Something went wrong.',
    body: 'MeterLuma could not show this panel. Your settings and connections are unchanged. Reload to try again.',
    reload: 'Reload',
  },
};
