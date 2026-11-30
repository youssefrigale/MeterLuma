import { num, plural } from '../runtime';

// Words and phrases shared across the panel. Numbers arrive already formatted unless a parameter is a number.
export const common = {
  refresh: 'Refresh',
  retry: 'Retry',
  cancel: 'Cancel',
  done: 'Done',
  unavailable: 'Unavailable',
  reading: 'Reading…',
  // Compact countdowns shown on narrow usage cards, for example "3d 4h", "4h 12m", "12m".
  duration: {
    daysHours: (days: number, hours: number) => `${num(days)}d ${num(hours)}h`,
    hoursMinutes: (hours: number, minutes: number) => `${num(hours)}h ${num(minutes)}m`,
    minutes: (minutes: number) => `${num(minutes)}m`,
  },
  // Full words, for sentences such as "Usage retry in 2 minutes".
  units: {
    days: (count: number) => plural(count, { one: `${num(count)} day`, other: `${num(count)} days` }),
    hours: (count: number) => plural(count, { one: `${num(count)} hour`, other: `${num(count)} hours` }),
    minutes: (count: number) => plural(count, { one: `${num(count)} minute`, other: `${num(count)} minutes` }),
    seconds: (count: number) => plural(count, { one: `${num(count)} second`, other: `${num(count)} seconds` }),
    tokens: (count: number, formatted: string) => plural(count, { one: `${formatted} token`, other: `${formatted} tokens` }),
  },
  reset: {
    unavailable: 'Reset time unavailable',
    due: 'Reset due',
    dueRefresh: 'Reset due · refresh to update',
    // time is a date and time such as "Nov 9, 3:40 PM".
    at: (time: string) => `Resets ${time}`,
    // duration is a compact countdown such as "3d 4h".
    in: (duration: string) => `Resets in ${duration}`,
  },
  // percent is already formatted, without the % sign, for example "42" or "<0.1".
  percentLeft: (percent: string) => `${percent}% left`,
  percentUsed: (percent: string) => `${percent}% used`,
  cachedSuffix: ' (cached)',
  // History windows. day is a short date such as "Oct 12".
  lastDays: (count: number) => plural(count, { one: `Last ${num(count)} day`, other: `Last ${num(count)} days` }),
  since: (day: string) => `Since ${day}`,
  // Codex reports plan codes; only the generic fallback is translated, plan names stay as products name them.
  subscriptionPlan: 'Subscription',
  notAffiliated: 'MeterLuma is not affiliated with or endorsed by Anthropic, OpenAI or Anysphere (Cursor).',
  cursorUnofficial: 'Uses an undocumented Cursor endpoint that is not endorsed by Cursor and may change or stop working without notice.',
  unofficial: 'Unofficial',
  claudeLocal: "MeterLuma reads token counts from Claude Code's local logs. It does not read the Claude sign-in or contact Anthropic.",
  claudeLive: 'MeterLuma reads the access token from Claude Code’s macOS Keychain entry or the selected profile’s credential file and sends it only to api.anthropic.com. Tokens stay out of settings, logs and exports. On macOS, MeterLuma starts Claude Code automatically when access expires so it can renew your sign-in. No prompt is sent; Claude Code manages token rotation and storage.',
  language: {
    heading: 'Language',
    description: 'MeterLuma follows your system language unless you choose one here.',
    system: 'System language',
    // name is the language's own name, for example "Français".
    systemWith: (name: string) => `System language (${name})`,
  },
};
