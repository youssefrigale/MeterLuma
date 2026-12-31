import { readCredentialWrites, type PendingCredentialWrite } from './connectionIntent';
import { readTrayPin, type TrayPin } from './trayPin';
import { notificationPreferences, type NotificationPreferences } from './notificationPreferences';
import { overviewCardKeys } from './collapsedCards';
import { additionalProviderOrder } from './providerOrder';
import { additionalConnections, additionalProvider, supportsLiveAdditionalQuota, type AdditionalConnection } from './additional/model';
import { currency } from './i18n/runtime';
import { isLanguageSetting, type LanguageSetting } from './i18n';
export type ProviderId = 'claude' | 'codex' | 'cursor';
// Sample data is a developer preview; release builds always use real-data mode.
export const DEMO_AVAILABLE = import.meta.env.DEV;
export type Theme = 'dark' | 'light' | 'system';
export type HistoryDays = 30 | 90 | 365;
export interface AccountProfile { key: string; providerId: ProviderId; label: string; directory: string; paused?: boolean }
// Always store the used threshold so existing rules retain their original meaning.
export interface AlertRule { key: string; providerId: string; connection?: string; metric?: string; remaining?: true; threshold: number; enabled: boolean }
export interface Settings {
  theme: Theme;
  demo: boolean;
  remaining: boolean;
  refreshMinutes: number;
  enabled: ProviderId[];
  liveProviders: ProviderId[];
  tokenProviders?: ProviderId[];
  pendingCredentialRemovals?: string[];
  pendingCredentialWrites?: PendingCredentialWrite[];
  // Explicit disconnects survive automatic local discovery and restarts.
  ignoredLocalProviders?: ProviderId[];
  resetStyle: 'relative' | 'absolute';
  timeFormat: 'auto' | '12' | '24';
  providerOrder: ProviderId[];
  historyDays: HistoryDays;
  profiles: AccountProfile[];
  alerts: AlertRule[];
  legalVersion: string;
  claudeLive?: boolean;
  additionalConnections?: AdditionalConnection[];
  pacing?: boolean;
  compactOverview?: boolean;
  trayPin?: TrayPin;
  trayMetric?: 'session' | 'weekly' | 'lowest';
  // How many providers the macOS menu bar shows side by side; 1 keeps the single provider you have open.
  trayProviders?: 1 | 3 | 5;
  panelShortcut?: string;
  notifications?: NotificationPreferences;
  expandedCards?: string[];
  additionalProviderOrder?: string[];
  // 'system' follows the computer's language when MeterLuma has it, otherwise English.
  language?: LanguageSetting;
}
export interface Metric { label: string; usedPercent: number; resetAt: number | null; periodMinutes?: number }
export interface UsageDay { date: string; inputTokens: number; cachedInputTokens: number; cacheWriteTokens: number; outputTokens: number; totalTokens: number; estimatedCostUsd?: number | null; unpricedTokens?: number; unpricedModels?: Record<string, number> }
export interface UsageHistory { rateTableDate?: string; periodDays?: number; available: boolean; partial: boolean; recordCount: number; scannedAt: number; today: string; coverageStart?: string | null; days: UsageDay[]; models: { name: string; totalTokens: number }[] }
export interface Provider {
  id: ProviderId;
  name: string;
  plan: string;
  codexAccount?: { credits: { hasCredits: boolean | null; unlimited: boolean | null; balance: number | null } | null; availableResets: number | null; includedUsageAllowed: boolean | null };
  claudeExtraUsage?: { spent: number | null; monthlyLimit: number | null; currency: string | null; decimalPlaces: number | null };
  color: string;
  initials: string;
  spendToday: number | null;
  metrics: Metric[];
  connectionKey?: string;
  accountLabel?: string;
  fetchedAt?: number;
  history?: UsageHistory;
  historyLoading?: boolean;
  // Local history arrived before the quota lookup settled; limits are still being read.
  quotaLoading?: boolean;
  quotaState?: import('./providerState').QuotaState;
  retryAt?: number;
  cached?: boolean;
  // History-only connections do not have subscription quota access.
  historyOnly?: boolean;
  tokenOnly?: boolean;
}
// A function update is merged into the latest settings, so a change made after an await keeps concurrent changes.
export type SettingsUpdate = Partial<Settings> | ((current: Settings) => Partial<Settings>);
export const defaults: Settings = { theme: 'system', demo: false, remaining: true, refreshMinutes: 5, enabled: ['claude', 'codex', 'cursor'], liveProviders: [], tokenProviders: [], ignoredLocalProviders: [], resetStyle: 'relative', timeFormat: 'auto', providerOrder: ['claude', 'codex', 'cursor'], historyDays: 30, profiles: [], alerts: [], legalVersion: '' };
export const SETTINGS_KEY = 'meterluma.settings.v2';
const providerIds: ProviderId[] = ['claude', 'codex', 'cursor'];

function alertRules(raw: unknown, claudeLive: boolean): AlertRule[] {
  if (!Array.isArray(raw)) return [];
  const rules: AlertRule[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const { key, providerId, connection, metric, remaining, threshold, enabled } = entry;
    if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(key) || rules.some(rule => rule.key === key)) continue;
    if (typeof providerId !== 'string' || !(providerIds.includes(providerId as ProviderId) || supportsLiveAdditionalQuota(providerId))) continue;
    if (providerId === 'claude' && !claudeLive) continue;
    if (connection !== undefined && (typeof connection !== 'string' || !/^[a-zA-Z0-9_:-]{1,100}$/.test(connection))) continue;
    if (typeof enabled !== 'boolean' || !Number.isFinite(threshold) || threshold < 1 || threshold > 100) continue;
    if (metric !== undefined && (typeof metric !== 'string' || !metric.trim() || metric.length > 64 || /[\u0000-\u001f\u007f]/.test(metric))) continue;
    if (remaining !== undefined && remaining !== true) continue;
    rules.push({ key, providerId, ...(connection ? { connection } : {}), ...(metric ? { metric } : {}), ...(remaining ? { remaining: true } : {}), threshold, enabled });
    if (rules.length === 12) break;
  }
  return rules;
}

export function settingsFromValue(value: unknown): Settings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...defaults };
  const parsed = value as Record<string, unknown>;
  const enabled = parsed.enabled;
  const liveProviders = parsed.liveProviders;
  return {
    theme: ['dark', 'light', 'system'].includes(String(parsed.theme)) ? parsed.theme as Theme : defaults.theme,
    // Older prototypes opened with fabricated previews. Migration always starts in real-data mode.
    demo: DEMO_AVAILABLE && typeof parsed.demo === 'boolean' ? parsed.demo : false,
    remaining: typeof parsed.remaining === 'boolean' ? parsed.remaining : defaults.remaining,
    refreshMinutes: [1, 5, 15, 30, 60].includes(Number(parsed.refreshMinutes)) ? Number(parsed.refreshMinutes) : defaults.refreshMinutes,
    enabled: Array.isArray(enabled) ? providerIds.filter(id => enabled.includes(id)) : [...defaults.enabled],
    liveProviders: Array.isArray(liveProviders) ? providerIds.filter(id => liveProviders.includes(id)) : [],
    pendingCredentialWrites: readCredentialWrites(parsed.pendingCredentialWrites),
    pendingCredentialRemovals: Array.isArray(parsed.pendingCredentialRemovals) ? [...new Set(parsed.pendingCredentialRemovals.filter((id): id is string => typeof id === 'string' && (id === 'codex' || id === 'cursor' || id.startsWith('external-') && !!additionalProvider(id.slice(9)))))].slice(0, 64) : [],
    tokenProviders: Array.isArray(parsed.tokenProviders) ? (['codex', 'cursor'] as ProviderId[]).filter(id => (parsed.tokenProviders as unknown[]).includes(id)) : [],
    ignoredLocalProviders: Array.isArray(parsed.ignoredLocalProviders) ? providerIds.filter(id => (parsed.ignoredLocalProviders as unknown[]).includes(id)) : [],
    resetStyle: parsed.resetStyle === 'absolute' ? 'absolute' : 'relative',
    timeFormat: parsed.timeFormat === '12' || parsed.timeFormat === '24' ? parsed.timeFormat : 'auto',
    historyDays: parsed.historyDays === 90 || parsed.historyDays === 365 ? parsed.historyDays : 30,
    legalVersion: typeof parsed.legalVersion === 'string' ? parsed.legalVersion : '',
    claudeLive: parsed.claudeLive === true,
    additionalConnections: additionalConnections(parsed.additionalConnections),
    notifications: parsed.notifications === undefined ? undefined : notificationPreferences(parsed.notifications),
    panelShortcut: typeof parsed.panelShortcut === 'string' && /^CommandOrControl\+(Shift|Alt)\+[A-Z]$/.test(parsed.panelShortcut) ? parsed.panelShortcut : undefined,
    pacing: parsed.pacing === true,
    compactOverview: parsed.compactOverview === true,
    expandedCards: overviewCardKeys(parsed.expandedCards),
    additionalProviderOrder: additionalProviderOrder(parsed.additionalProviderOrder),
    trayPin: readTrayPin(parsed.trayPin),
    trayMetric: parsed.trayMetric === 'weekly' || parsed.trayMetric === 'lowest' ? parsed.trayMetric : 'session',
    trayProviders: parsed.trayProviders === 3 || parsed.trayProviders === 5 ? parsed.trayProviders : 1,
    language: isLanguageSetting(parsed.language) ? parsed.language : 'system',
    profiles: Array.isArray(parsed.profiles) ? parsed.profiles.filter((row): row is AccountProfile => !!row && typeof row === 'object' && typeof row.key === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(row.key) && providerIds.includes(row.providerId) && typeof row.label === 'string' && row.label.trim().length > 0 && row.label.length <= 60 && typeof row.directory === 'string' && row.directory.trim().length > 0 && row.directory.length <= 1024).filter((row, index, rows) => rows.findIndex(other => other.key === row.key) === index).slice(0, 12).map(row => ({ ...row, paused: row.paused === true })) : [],
    alerts: alertRules(parsed.alerts, parsed.claudeLive === true),
    providerOrder: Array.isArray(parsed.providerOrder) ? [...new Set(parsed.providerOrder.filter((id): id is ProviderId => providerIds.includes(id as ProviderId))), ...providerIds.filter(id => !(parsed.providerOrder as unknown[]).includes(id))] : [...providerIds],
  };
}

export function readSettings(): Settings {
  try {
    const current = localStorage.getItem(SETTINGS_KEY);
    const raw = current ?? localStorage.getItem('meterluma.settings.v1');
    if (!raw) return { ...defaults };
    const parsed: unknown = JSON.parse(raw);
    if (!current && parsed && typeof parsed === 'object') return settingsFromValue({ ...parsed, demo: false });
    return settingsFromValue(parsed);
  } catch { return { ...defaults }; }
}

// Resets display preferences only. Consent, connections, hidden providers, local accounts and alerts are kept.
export function resetPreferences(current: Settings): Settings {
  return { ...defaults, enabled: [...current.enabled], providerOrder: [...defaults.providerOrder], legalVersion: current.legalVersion, claudeLive: current.claudeLive, liveProviders: current.liveProviders, tokenProviders: current.tokenProviders ?? [], pendingCredentialRemovals: current.pendingCredentialRemovals, pendingCredentialWrites: current.pendingCredentialWrites, ignoredLocalProviders: current.ignoredLocalProviders ?? [], profiles: current.profiles, alerts: current.alerts, additionalConnections: current.additionalConnections, panelShortcut: current.panelShortcut, notifications: current.notifications, language: current.language };
}

export const localDate = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
function sampleHistory(anchor: number): UsageHistory {
  const days = dailySpend.claude.map((spend, index) => { const date = new Date(anchor); date.setDate(date.getDate() - 13 + index); const total = Math.round(spend * 240_000); return { date: localDate(date), inputTokens: Math.round(total * .9), cachedInputTokens: Math.round(total * .7), cacheWriteTokens: 0, outputTokens: total - Math.round(total * .9), totalTokens: total, estimatedCostUsd: spend, unpricedTokens: 0 }; });
  return { available: true, partial: false, recordCount: 14, scannedAt: anchor, today: days[13].date, coverageStart: days[0].date, periodDays: 14, days, models: [{ name: 'Sample model A', totalTokens: Math.round(days.reduce((sum, day) => sum + day.totalTokens, 0) * .7) }, { name: 'Sample model B', totalTokens: Math.round(days.reduce((sum, day) => sum + day.totalTokens, 0) * .3) }] };
}

export function sampleProviders(anchor: number): Provider[] {
  const hour = 3_600_000;
  return [
    { id: 'claude', name: 'Claude', plan: 'Local history', color: '#515157', initials: '', spendToday: 4.26, historyOnly: true, metrics: [], history: sampleHistory(anchor) },
    { id: 'codex', name: 'Codex', plan: 'Pro', color: '#85858c', initials: '', spendToday: 3.14, metrics: [
      { label: 'Session', usedPercent: 22, resetAt: anchor + 3.65 * hour },
      { label: 'Weekly', usedPercent: 47, resetAt: anchor + 102 * hour },
    ] },
    { id: 'cursor', name: 'Cursor', plan: 'Pro', color: '#b8b8bf', initials: '', spendToday: 1.02, metrics: [
      { label: 'Monthly', usedPercent: 76, resetAt: anchor + 264 * hour },
    ] },
  ];
}

export const dailySpend: Record<ProviderId, number[]> = {
  claude: [2.1, 2.9, 1.5, 3.7, 2.6, 4.3, 3.1, 1.7, 3.7, 2.9, 4.1, 3.3, 2.4, 4.26],
  codex: [1.4, 2.1, 1.2, 2.5, 2.9, 2.2, 1.5, 2.5, 1.6, 2.8, 1.8, 2.2, 2.7, 3.14],
  cursor: [0.4, 0.6, 0.8, 0.6, 1.0, 0.8, 1.1, 0.4, 0.9, 0.7, 1.1, 0.5, 0.8, 1.02],
};
// In the reader's own format: $4.26 in English, 4,26 $US in French, US$ 4,26 in Brazilian Portuguese.
export function money(value: number, code = 'USD') { return currency(value, code); }
export { countdown } from './format';
