import { AppSelect } from './AppSelect';
import { pinnedTrayReading } from './trayPin';
import { connectionLabel } from './providerConnections';
import { useEffect, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { Icon, Mark } from './icons';
import { readSettings, resetPreferences, sampleProviders, dailySpend, money, SETTINGS_KEY, type Provider, type Metric, type Settings, type SettingsUpdate, type ProviderId } from './model';
import { hasQuotas, useLiveProviders } from './useLiveProviders';
import { useLocalDiscovery } from './useLocalDiscovery';
import { QuickSettings, SettingsNavigation } from './QuickSettings';
import { QuickProvider, colors, thirtyDaySpend } from './QuickProvider';
import { ProviderLogo } from './ProviderLogo';
import { LegalMaterials, LicenseGate } from './LegalNotice';
import { Modal } from './Modal';
import { CredentialRecovery } from './CredentialRecovery';
import { QuickConnections } from './QuickConnections';
import { useNativeUsageWake } from './useNativeUsageWake';
import { alertFreshness, UsageAlerts } from './Alerts';
import { retryCountdown } from './providerState';
import { APP_VERSION, BUILD_ID, LOW_ALLOWANCE_REMAINING, count, formatDay, formatTime, planLabel, providerNames, quotaPercent, remainingPercent, visibleMetrics, wholeRemainingPercent } from './format';
import { costRow } from './costRows';
import { UnpricedModels } from './UsageHistory';
import { NotAffiliated } from './ProviderNotes';
import { usePanelHeight } from './usePanelHeight';
import { orderedAdditional } from './providerOrder';
import { useAdditionalProviders } from './additional/useAdditionalProviders';
import { additionalHasAllowance, additionalCacheDeadline, visibleAdditionalReadings, additionalConnections, additionalProvider, type AdditionalSnapshot, type AdditionalAmount } from './additional/model';
import { AdditionalProvider, amountText } from './additional/AdditionalProvider';
import { AdditionalLogo } from './additional/AdditionalLogo';
import { AdditionalConnections } from './additional/AdditionalConnections';
import { selectTrayMetric } from './pacing';
import { DiagnosticTools } from './DiagnosticTools';
import { usePanelShortcut } from './usePanelShortcut';
import { useUsageNotifications } from './useUsageNotifications';
import { toggleExpandedCard } from './collapsedCards';
import { LowAllowanceOverview } from './LowAllowanceOverview';
import { notificationReadings } from './notificationPolicy';
import { trayWarningReasons } from './trayWarnings';
import { m, nativeText } from './i18n';
import { useLanguage } from './useLanguage';
import { windowsTrayIcon } from './windowsTrayIcon';

type View = 'overview' | 'costs' | 'connections' | 'settings' | 'help' | ProviderId | `additional:${string}`;
type Range = 'Today' | 'Yesterday' | '30 Days';

function rangeName(range: Range) { return range === 'Today' ? m.panel.costs.today : range === 'Yesterday' ? m.panel.costs.yesterday : m.panel.costs.days30; }

function primaryTrayMetric(provider: Provider, now: number, selection: Settings['trayMetric']) {
  const metrics = visibleMetrics(provider, now);
  return selectTrayMetric(metrics,selection);
}

function snapshotTrayMetric(snapshot: AdditionalSnapshot, now: number, selection: Settings['trayMetric']) {
  return selectTrayMetric(visibleAdditionalReadings(snapshot, now).metrics, selection);
}

type TrayItem = { provider: string; remaining?: number; value?: string; cached: boolean; demo: boolean; warning: boolean };

type TrayReading = { status: TrayItem; description: string };

function coreDescription(provider: Provider, metric: Metric) {
  return m.panel.tray.limit(provider.name, nativeText(metric.label), quotaPercent(remainingPercent(metric.usedPercent))) + (provider.cached ? m.common.cachedSuffix : '');
}

function additionalDescription(snapshot: AdditionalSnapshot, metric?: Metric, amount?: AdditionalAmount) {
  const value = metric ? m.panel.tray.limit('', nativeText(metric.label), quotaPercent(remainingPercent(metric.usedPercent))).trim()
    : amount ? `${nativeText(amount.label)}: ${amountText(amount)}` : m.panel.tray.usageUnavailable;
  return `${snapshot.name} · ${value}${snapshot.cached ? m.common.cachedSuffix : ''}`;
}

function macTooltip(visible: string[], warnings: string[], other: string[], demo: boolean) {
  const first = [...new Set(visible)];
  const rest = [...new Set(other)].filter(value => !first.includes(value));
  const text = (demo ? m.panel.tray.demoPrefix : '') + [...first, warnings.join('; '), ...rest].filter(Boolean).join(' · ');
  const characters = Array.from(text);
  return characters.length > 1024 ? characters.slice(0, 1023).join('') + '…' : text;
}

// Several providers side by side in the macOS menu bar, in sidebar order: core providers, then additional ones.
// One entry per provider; history-only connections have no allowance to show.
function trayStrip(providers: Provider[], additional: AdditionalSnapshot[], now: number, settings: Settings): TrayReading[] {
  const items: TrayReading[] = [];
  for (const provider of providers) {
    if (provider.historyOnly || items.some(item => item.status.provider === provider.id)) continue;
    const metric = primaryTrayMetric(provider, now, settings.trayMetric);
    if (metric) items.push({ description: coreDescription(provider, metric), status: { provider: provider.id, remaining: wholeRemainingPercent(metric.usedPercent), cached: !!provider.cached, demo: settings.demo, warning: !settings.demo && 100 - metric.usedPercent <= LOW_ALLOWANCE_REMAINING } });
  }
  for (const snapshot of additional) {
    if (!additionalHasAllowance(snapshot.id) || items.some(item => item.status.provider === snapshot.id)) continue;
    const metric = snapshotTrayMetric(snapshot, now, settings.trayMetric);
    const amount = visibleAdditionalReadings(snapshot, now).amounts[0];
    const value = !metric && amount ? amountText(amount) : undefined;
    if (metric) items.push({ description: additionalDescription(snapshot, metric), status: { provider: snapshot.id, remaining: wholeRemainingPercent(metric.usedPercent), cached: snapshot.cached, demo: false, warning: 100 - metric.usedPercent <= LOW_ALLOWANCE_REMAINING } });
    else if (value) items.push({ description: additionalDescription(snapshot, undefined, amount), status: { provider: snapshot.id, value, cached: snapshot.cached, demo: false, warning: false } });
  }
  return items;
}

export default function QuickView() {
  const [settings, setSettings] = useState(readSettings);
  // Updates merge into the newest settings, including changes made while a handler awaited.
  const latestSettings = useRef(settings);
  const languageReady = useLanguage(settings.language);
  latestSettings.current = settings;
  const shortcut = usePanelShortcut(settings.panelShortcut, panelShortcut => updateSettings({ panelShortcut }));
  const [anchor] = useState(Date.now);
  const [, setClockTime] = useState(Date.now);
  // Background lookups can render after the hidden panel has stopped its display timer.
  const now = Date.now();
  const [refreshed, setRefreshed] = useState(Date.now);
  const selectedProviders = new Set(settings.demo ? settings.enabled : [
    ...settings.liveProviders,
    ...settings.profiles.filter(profile => !profile.paused && !settings.tokenProviders?.includes(profile.providerId)).map(profile => profile.providerId),
  ]);
  // Resolve the native launch route once so refreshes never override explicit navigation.
  const [view, setView] = useState<View>(() =>
    location.hash === '#codex' && !settings.demo && settings.enabled.includes('codex') && selectedProviders.has('codex')
      ? 'codex' : 'overview');
  const [profileKey, setProfileKey] = useState('');
  const [range, setRange] = useState<Range>('Today');
  const [options, setOptions] = useState(false);
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<'license' | 'reset' | 'navigation' | 'providerOptions' | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const optionsButton = useRef<HTMLButtonElement>(null);
  const optionsMenu = useRef<HTMLDivElement>(null);
  const live = useLiveProviders(settings);
  const additionalReadings = useAdditionalProviders(settings);
  const additional = { ...additionalReadings, results: orderedAdditional(additionalReadings.results, settings.additionalProviderOrder) };
  const connectedAdditional = settings.demo ? [] : orderedAdditional(additionalConnections(settings.additionalConnections), settings.additionalProviderOrder).filter(connection => additionalProvider(connection.id)?.state === 'ready');
  const additionalNavigation = connectedAdditional.filter(connection => connection.enabled !== false);
  const additionalId = view.startsWith('additional:') ? view.slice(11) : undefined;
  const additionalSpec = additionalId ? additionalProvider(additionalId) : undefined;
  const additionalActive = additional.results.find(result => result.id === additionalId);
  const discovery = useLocalDiscovery(settings, updateSettings);
  const catalog = sampleProviders(anchor);
  const providers = (settings.demo ? catalog.filter(provider => settings.enabled.includes(provider.id)) : live.results.flatMap(result => result.provider ? [result.provider] : [])).sort((a, b) => settings.providerOrder.indexOf(a.id) - settings.providerOrder.indexOf(b.id));
  const readings = notificationReadings(settings, providers, additional.results, now);
  const notifications = useUsageNotifications({ readings, settings, languageReady, providers, additional: additional.results, remember: notifications => updateSettings({ notifications }) });
  const navigationProviders = settings.providerOrder.flatMap(id => settings.enabled.includes(id) && selectedProviders.has(id) ? catalog.filter(provider => provider.id === id) : []);
  const selectedViewAvailable = navigationProviders.some(provider => provider.id === view);
  const hasChosenProviders = navigationProviders.length > 0 || additionalNavigation.length > 0;
  // A connection that failed without any data still gets a details page with its state and a retry.
  const failed: Provider[] = settings.demo ? [] : live.results.filter(result => result.id === view && !result.provider && result.error).map(result => ({ id: result.id, name: providerNames[result.id], plan: '', color: colors[result.id], initials: '', spendToday: null, metrics: [], historyOnly: !hasQuotas(result.id, settings), tokenOnly: result.key.startsWith('token-'), quotaState: hasQuotas(result.id, settings) ? result.quotaFailure?.code ?? 'unavailable' : undefined, retryAt: result.quotaFailure?.retryAt, connectionKey: result.key, accountLabel: result.label }));
  const details = [...providers.filter(provider => provider.id === view), ...failed];
  const detail = details.find(provider => provider.connectionKey === profileKey) ?? details[0];
  const isProviderView = view === 'claude' || view === 'codex' || view === 'cursor';
  const activeResult = live.results.find(row => row.key === detail?.connectionKey);
  const lastReading = Math.max(live.updatedAt ?? 0, ...additional.results.flatMap(row => row.lastSuccessAt ?? []));
  const displayedFetchedAt = isProviderView ? activeResult?.lastSuccessAt : additionalId ? additionalActive?.lastSuccessAt : lastReading;
  const costs = view !== 'costs' ? [] : settings.demo
    ? providers.map(provider => ({ ...provider, key: provider.id, cost: range === 'Today' ? provider.spendToday! : range === 'Yesterday' ? dailySpend[provider.id].at(-2)! : thirtyDaySpend(provider.id), unpriced: 0, unpricedModels: [] as [string, number][], rateTableDate: undefined, label: '', shorter: false, status: '', note: undefined }))
    : live.results.map(connection => costRow(connection, range));
  const pricedCosts = costs.filter(provider => provider.cost !== null);
  const total = pricedCosts.reduce((sum, provider) => sum + provider.cost!, 0);
  const unpriced = costs.reduce((sum, provider) => sum + provider.unpriced, 0);
  const showCoverage = range === '30 Days' && costs.some(provider => provider.shorter);
  const rateDates = [...new Set(costs.flatMap(provider => provider.rateTableDate ? [provider.rateTableDate] : []))];
  const interval = Math.max(5, settings.refreshMinutes) * 60_000;
  const nextRefreshAt = Math.min(...[live.nextRefreshAt, additional.nextRefreshAt].filter((time): time is number => time !== null));
  const nextRefresh = settings.demo ? Math.max(1, Math.ceil((interval - (now - refreshed) % interval) / 60_000)) : Number.isFinite(nextRefreshAt) ? Math.max(1, Math.ceil((nextRefreshAt - now) / 60_000)) : Math.max(5, settings.refreshMinutes);
  const retryAt = detail?.retryAt ?? additionalActive?.retryAt;
  function lastUpdateLabel() {
    const labels = m.panel.status;
    if (settings.demo) return labels.sampleDataOnly;
    if (detail?.historyOnly) return detail.history ? labels.scanned(formatTime(detail.history.scannedAt, settings.timeFormat)) : labels.recordedLocalHistory;
    if (displayedFetchedAt) {
      const describe = isProviderView || additionalId
        ? detail?.cached || additionalActive?.snapshot?.cached ? labels.cachedFrom : labels.fetched
        : labels.updated;
      return describe(formatTime(displayedFetchedAt, settings.timeFormat));
    }
    if (detail?.quotaState === 'rate_limited' || (retryAt ?? 0) > now) return labels.usageRateLimited;
    if (detail?.history) return labels.scanned(formatTime(detail.history.scannedAt, settings.timeFormat));
    if (!hasChosenProviders) return labels.connectToRefresh;
    return live.loading || additional.loading ? m.panel.tray.readingUsage : m.panel.tray.usageUnavailable;
  }
  const updateStatus = lastUpdateLabel();
  const updateHint = retryAt && retryAt > now ? m.panel.status.withRetry(updateStatus, retryCountdown(retryAt, now)) : updateStatus;
  const coreDescriptions = providers.flatMap(provider => {
    const metric = primaryTrayMetric(provider, now, settings.trayMetric);
    return metric ? [coreDescription(provider, metric)] : [];
  });
  const historyOnly = providers.some(row => row.historyOnly || row.history?.available) || additional.results.some(row => row.snapshot && !additionalHasAllowance(row.id));
  const noTrayLimit = historyOnly ? m.panel.tray.recordedLocalHistory : live.loading || additional.loading ? m.panel.tray.readingUsage : hasChosenProviders ? m.panel.tray.usageUnavailable : m.panel.tray.chooseProviders;
  const traySummary = `${settings.demo ? m.panel.tray.demoPrefix : ''}${coreDescriptions.join(' · ') || noTrayLimit}`;
  const trayProvider = [detail, ...providers].find(provider => provider && !provider.historyOnly && visibleMetrics(provider, now).length > 0);
  const trayMetric = trayProvider && primaryTrayMetric(trayProvider, now, settings.trayMetric);
  const trayRemaining = trayMetric && wholeRemainingPercent(trayMetric.usedPercent);
  const additionalTray = (trayProvider ? [additionalActive] : [additionalActive, ...additional.results]).find(result => {
    if (!result?.snapshot || !additionalHasAllowance(result.id)) return false;
    const { metrics, amounts } = visibleAdditionalReadings(result.snapshot, now);
    return metrics.length > 0 || amounts.length > 0;
  })?.snapshot;
  const additionalTrayMetric = additionalTray && snapshotTrayMetric(additionalTray, now, settings.trayMetric);
  const additionalAmount = additionalTray && visibleAdditionalReadings(additionalTray, now).amounts[0];
  const additionalTrayValue = !additionalTrayMetric && additionalAmount ? amountText(additionalAmount) : undefined;
  const displayedTrayMetric = additionalTray && (additionalTrayMetric || additionalTrayValue) ? additionalTrayMetric : trayMetric;
  const trayLimit = settings.trayProviders ?? 1;
  // Before the first reading arrives, show the provider whose allowance is being fetched.
  const pendingTrayIds = displayedTrayMetric || additionalTrayValue || settings.demo ? [] : [
    ...navigationProviders.filter(({ id }) => hasQuotas(id, settings) && live.results.some(row => row.id === id && row.quotaLoading)).map(({ id }) => id),
    ...additionalNavigation.filter(({ id }) => additionalHasAllowance(id) && additional.results.some(row => row.id === id && row.loading)).map(({ id }) => id),
  ];
  const viewedId = additionalId ?? view;
  const pendingTrayId = trayLimit === 1 && pendingTrayIds.includes(viewedId) ? viewedId : pendingTrayIds[0];
  const additionalSummary = additionalTray && additionalDescription(additionalTray, additionalTrayMetric, additionalAmount);
  const usageSummary = pendingTrayId ? m.panel.tray.readingUsage : additionalSummary ?? traySummary;
  const pinnedCore = settings.trayPin && providers.find(row => row.id === settings.trayPin!.provider && (row.connectionKey ?? row.id) === settings.trayPin!.connection);
  const trayWarnings = settings.demo ? [] : trayWarningReasons(live.results, additional.results, settings.trayPin ? pinnedCore : trayProvider, { now, interval });
  const trayWarning = !settings.demo && displayedTrayMetric !== undefined && 100 - displayedTrayMetric.usedPercent <= LOW_ALLOWANCE_REMAINING;
  const pin = settings.trayPin && !settings.demo ? pinnedTrayReading(settings.trayPin, providers, additional.results, settings, now) : undefined;
  const trayCandidates = trayLimit > 1 ? trayStrip(providers, additional.results.flatMap(result => result.snapshot ? [result.snapshot] : []), now, settings) : [];
  const orderedCandidates = pin ? [pin, ...trayCandidates.filter(item => item.status.provider !== pin.status.provider)] : trayCandidates;
  const trayItems = orderedCandidates.slice(0, trayLimit);
  const trayStripKey = trayLimit > 1 ? JSON.stringify({ items: trayItems.map(item => item.status), more: orderedCandidates.length - trayItems.length }) : '';
  const firstReading = pin?.description ?? (pendingTrayId ? m.panel.tray.readingUsage : additionalSummary ?? (trayProvider && trayMetric ? coreDescription(trayProvider, trayMetric) : noTrayLimit));
  const warningSummary = trayWarnings.join('; ');
  const menuSummary = document.documentElement.classList.contains('native-macos')
    ? macTooltip(trayItems.length ? trayItems.map(item => item.description) : [firstReading], trayWarnings, coreDescriptions, settings.demo)
    : (pin ? [pin.description, warningSummary] : [warningSummary, usageSummary]).filter(Boolean).join(' · ').slice(0, 160);
  const pinnedStatus = pin && JSON.stringify(pin.status);
  const pageNames: Record<string, string> = { overview: m.panel.pages.overview, costs: m.panel.pages.cost, connections: m.panel.pages.connections, settings: m.panel.pages.settings, help: m.panel.pages.about, ...providerNames };
  const pageName = additionalSpec?.name ?? pageNames[view] ?? 'MeterLuma';

  useEffect(() => {
    document.documentElement.classList.add('tray-panel');
    const sync = (event: StorageEvent) => { if (event.key === SETTINGS_KEY) setSettings(readSettings()); };
    window.addEventListener('storage', sync);
    return () => { document.documentElement.classList.remove('tray-panel'); window.removeEventListener('storage', sync); };
  }, []);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = settings.theme === 'system' ? media.matches ? 'dark' : 'light' : settings.theme; };
    apply(); media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);
  useEffect(() => {
    let timer: number | undefined;
    const tick = () => { if (document.visibilityState !== 'hidden') setClockTime(Date.now()); };
    const visibility = () => {
      window.clearInterval(timer); timer = undefined;
      if (document.visibilityState !== 'hidden') { tick(); timer = window.setInterval(tick, 30_000); }
    };
    visibility();
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', visibility);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  // Calendar boundaries change what the panel, notifications and tray may display
  // even when no provider is due for a new request.
  const freshness = alertFreshness(settings.refreshMinutes);
  const snapshots = [...providers, ...additional.results.flatMap(row => row.snapshot ?? [])];
  const expiry = settings.demo ? Infinity : Math.min(...snapshots.flatMap(snapshot => {
    if (snapshot.fetchedAt === undefined) return [];
    const fetched = snapshot.fetchedAt;
    const times = snapshot.metrics.flatMap(metric => metric.resetAt ?? []);
    times.push(fetched, fetched + 2 * interval + 1);
    if (!snapshot.cached) {
      times.push(fetched + freshness + 1);
      if ('claudeExtraUsage' in snapshot && snapshot.claudeExtraUsage) times.push(fetched + 300_001);
    } else if ('amounts' in snapshot) {
      if (now < additionalCacheDeadline(snapshot)) times.push(additionalCacheDeadline(snapshot));
    } else if (visibleMetrics(snapshot, now).length) {
      times.push(fetched + 86_400_001);
      if (snapshot.metrics.some(metric => metric.resetAt === null)) times.push(fetched + 300_001);
    }
    return times.filter(time => time > now);
  }));
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const timer = window.setTimeout(() => setClockTime(Date.now()), Math.min(2_147_483_647, Math.max(0, expiry - Date.now())));
    return () => window.clearTimeout(timer);
  }, [expiry]);
  useNativeUsageWake(Math.min(nextRefreshAt, expiry, notifications.nextReminderAt), () => {
    live.recheck();
    additional.recheck();
    notifications.recheck();
    setClockTime(Date.now());
  });
  useEffect(() => { if (isProviderView && !selectedViewAvailable) setView('overview'); }, [selectedViewAvailable, isProviderView]);
  useEffect(() => { if (additionalId && !additionalNavigation.some(connection => connection.id === additionalId)) setView('overview'); }, [additionalId, JSON.stringify(additionalNavigation)]);
  useEffect(() => { if (view === 'costs' && !hasChosenProviders) setView('overview'); }, [view, hasChosenProviders]);
  // The panel is never reloaded, so messages are cleared on navigation and after a short time.
  useEffect(() => { scroll.current?.scrollTo(0, 0); setOptions(false); setMessage(''); }, [view]);
  useEffect(() => { if (!message) return; const timer = window.setTimeout(() => setMessage(''), 8000); return () => clearTimeout(timer); }, [message]);
  usePanelHeight(panel, setMessage);
  useEffect(() => {
    if (!options) return;
    optionsMenu.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const outside = (event: PointerEvent) => { if (!optionsMenu.current?.contains(event.target as Node) && !optionsButton.current?.contains(event.target as Node)) setOptions(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [options]);
  useEffect(() => {
    if (!isTauri()) return;
    const currentStatus = additionalTray && (additionalTrayMetric || additionalTrayValue) ? { provider: additionalTray.id, ...(additionalTrayMetric ? { remaining: wholeRemainingPercent(additionalTrayMetric.usedPercent) } : { value: additionalTrayValue }), cached: additionalTray.cached, demo: false, warning: trayWarning }
      : trayProvider && trayRemaining !== undefined ? { provider: trayProvider.id, remaining: trayRemaining, cached: !!trayProvider.cached, demo: settings.demo, warning: trayWarning }
      : pendingTrayId ? { provider: pendingTrayId, value: '…', cached: false, demo: false, warning: false } : null;
    const status: TrayItem | null = pinnedStatus ? JSON.parse(pinnedStatus) : currentStatus;
    let current = true;
    // With several providers chosen, the menu bar draws the strip instead of the single status.
    const strip: { items?: TrayItem[]; more?: number } = trayStripKey ? JSON.parse(trayStripKey) : {};
    const send = (windowsIcon?: number[] | null) => {
      if (!current) return;
      void invoke('set_tray_summary', {
        summary: menuSummary, status, ...strip, ...(windowsIcon === undefined ? {} : { windowsIcon }),
      }).catch(() => { if (current) setMessage(m.panel.messages.menuBarFailed); });
    };
    if (!document.documentElement.classList.contains('native-windows')) send();
    else if (!status) send(null);
    else void windowsTrayIcon(status.provider).then(send);
    return () => { current = false; };
  }, [menuSummary, trayProvider?.id, trayRemaining, trayProvider?.cached, additionalTray?.id, additionalTray?.cached, additionalTrayMetric?.usedPercent, additionalTrayValue, trayWarning, settings.demo, trayStripKey, pendingTrayId, pinnedStatus]);

  function updateSettings(update: SettingsUpdate) {
    const current = latestSettings.current;
    const next = { ...current, ...(typeof update === 'function' ? update(current) : update) };
    return persistSettings(next);
  }
  function persistSettings(next: Settings) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); latestSettings.current = next; setSettings(next); setMessage(''); return true; }
    catch { setMessage(m.panel.messages.settingsNotSaved); return false; }
  }
  function cardFold(key: string, open: () => void) {
    return { open, collapsed: !settings.expandedCards?.includes(key), toggle: () => updateSettings({ expandedCards: toggleExpandedCard(settings.expandedCards ?? [], key) }) };
  }
  function show(next: View) { setDialog(null); setView(next); setOptions(false); }
  function resetDisplay() {
    if (persistSettings(resetPreferences(latestSettings.current))) { setDialog(null); setMessage(m.panel.messages.preferencesReset); }
  }
  function refresh() { discovery.refresh(); live.refresh(); additional.refresh(); setRefreshed(Date.now()); setClockTime(Date.now()); setOptions(false); setMessage(''); }
  const failures = !settings.demo ? live.results.filter(result => (view === 'overview' || result.id === view) && ((result.loading && !result.provider) || result.error)) : [];
  const inSettings = view === 'settings';
  const switcherIcon = isProviderView ? <ProviderLogo id={view} size={25}/>
    : additionalSpec ? <AdditionalLogo id={additionalSpec.id}/>
    : view === 'overview' ? <Mark size={25}/>
    : <Icon name={inSettings ? 'settings' : view === 'costs' ? 'activity' : view === 'connections' ? 'link' : 'info'} size={23}/>;
  const closeProviderOptions = dialog === 'providerOptions' ? () => setDialog(null) : undefined;
  const navigation = <>
      <button className={view === 'overview' ? 'active' : ''} aria-label={m.panel.pages.overview} aria-current={view === 'overview' ? 'page' : undefined} title={m.panel.pages.overview} onClick={() => show('overview')}><Mark size={25}/></button>
      <div className="quick-rail-providers">{navigationProviders.map(provider => <button key={provider.id} className={view === provider.id ? 'active' : ''} aria-label={m.panel.providerDetails(provider.name)} aria-current={view === provider.id ? 'page' : undefined} title={provider.name} onClick={() => show(provider.id)}><ProviderLogo id={provider.id} size={22}/></button>)}{additionalNavigation.map(connection => <button key={connection.id} className={additionalId === connection.id ? "active" : ""} aria-label={m.panel.providerDetails(additionalProvider(connection.id)!.name)} aria-current={additionalId === connection.id ? "page" : undefined} title={connection.label} onClick={() => show(`additional:${connection.id}`)}><AdditionalLogo id={connection.id}/></button>)}</div>
      {hasChosenProviders && <button className={view === 'costs' ? 'active' : ''} aria-label={m.panel.pages.costs} aria-current={view === 'costs' ? 'page' : undefined} title={m.panel.pages.costs} onClick={() => show('costs')}><Icon name="activity" size={20} selected={view === 'costs'}/></button>}
      <div className="quick-rail-bottom"><button className={view === 'connections' ? 'active' : ''} aria-label={m.panel.pages.connections} aria-current={view === 'connections' ? 'page' : undefined} title={m.panel.pages.connections} onClick={() => show('connections')}><Icon name="link" size={20} selected={view === 'connections'}/></button><button className={view === 'help' ? 'active' : ''} aria-label={m.panel.pages.help} aria-current={view === 'help' ? 'page' : undefined} title={m.panel.pages.help} onClick={() => show('help')}><Icon name="info" size={20} selected={view === 'help'}/></button><button className={view === 'settings' ? 'active' : ''} aria-label={m.panel.pages.settings} aria-current={view === 'settings' ? 'page' : undefined} title={m.panel.pages.settings} onClick={() => show('settings')}><Icon name="settings" size={20} selected={view === 'settings'}/></button></div>
    </>;
  const header = <header className="quick-header">
        <button className="dial-switcher" aria-label={m.panel.navigation} title={m.panel.navigation} aria-haspopup="dialog" onClick={() => setDialog('navigation')}>
          {switcherIcon}<Icon name="down" size={12}/>
        </button>
        <div><h1>{pageName}</h1>{settings.demo && <span className="quick-mode">{m.panel.demo}</span>}</div>{isProviderView && detail && <span className="quick-plan" title={connectionLabel(detail.accountLabel)}>{detail.historyOnly ? m.panel.plan.localHistory : visibleMetrics(detail, now).length ? detail.cached ? m.panel.plan.cachedQuotas : nativeText(planLabel(detail)) : detail.quotaLoading ? m.panel.plan.reading : detail.quotaState === 'rate_limited' ? m.panel.plan.rateLimited : detail.quotaState === 'sign_in_required' ? m.panel.plan.signIn : m.panel.plan.unavailable}</span>}{additionalSpec && additionalActive?.snapshot?.plan && <span className="quick-plan">{nativeText(additionalActive.snapshot.plan)}</span>}<button className="quick-refresh" aria-label={m.panel.refreshUsage} disabled={live.loading || additional.loading} onClick={refresh}><Icon name="refresh" size={17}/></button>
        {(detail || additionalSpec) && <button className="dial-options" aria-label={m.provider.dial.options(pageName)} title={m.provider.dial.options(pageName)} aria-haspopup="dialog" onClick={() => setDialog('providerOptions')}><Icon name="more" size={20}/></button>}
      </header>;
  return <main className="quick-view dial-view" aria-label={m.panel.label} ref={panel}>
    {dialog === 'navigation' && <Modal title={m.panel.navigation} onClose={() => setDialog(null)}><nav className="dial-navigation" aria-label={m.panel.navigation}>{navigation}</nav></Modal>}
    <LicenseGate settings={settings} update={updateSettings}/>
    <div className="quick-body">
      <div className={inSettings ? 'panel-top settings-top' : 'panel-top'}>
        {header}
        {inSettings && <SettingsNavigation scroll={scroll}/>}
      </div>
      <div className="quick-scroll" tabIndex={0} ref={scroll} role="region" aria-label={m.panel.content}><div className="quick-content">
      <UsageAlerts additional={additional.results} settings={settings} providers={providers} now={now}/>
      {view === 'overview' && <>{!settings.demo && <LowAllowanceOverview readings={readings} settings={settings} now={now} open={account => { if (account.provider === account.view) setProfileKey(account.connection); show(account.view); scroll.current?.focus({ preventScroll: true }); }}/>}
      <div className={`quick-providers${settings.compactOverview ? " is-compact" : ""}`}>{providers.map(provider => <QuickProvider key={provider.connectionKey ?? provider.id} provider={provider} settings={settings} now={now} fold={cardFold(`core:${provider.id}:${provider.connectionKey ?? provider.id}`, () => { setProfileKey(provider.connectionKey ?? ''); show(provider.id); })}/>)}{additional.results.map(result => <AdditionalProvider key={result.id} result={result} settings={settings} now={now} retry={() => additional.refresh(result.id)} fold={cardFold(`additional:${result.id}`, () => show(`additional:${result.id}`))}/>)}</div>{!providers.length && !additionalNavigation.length && !live.loading && <div className="quick-empty"><p>{m.panel.overview.empty}</p><button onClick={() => setView('connections')}>{m.panel.overview.chooseProviders} <Icon name="arrow" size={14}/></button></div>}{settings.demo && providers.length > 0 && <button className="quick-cost-summary" onClick={() => setView('costs')}><span>{m.panel.overview.sampleSpendToday}</span><strong>{money(providers.reduce((sum, provider) => sum + provider.spendToday!, 0))}</strong><Icon name="chevron" size={13}/></button>}</>}
      {isProviderView && details.length > 1 && <label className="quick-account-picker">{m.panel.localAccount}<AppSelect aria-label={m.panel.localAccount} value={detail.connectionKey} onValueChange={value => setProfileKey(value)}>{details.map(provider => <option key={provider.connectionKey} value={provider.connectionKey}>{connectionLabel(provider.accountLabel) ?? m.panel.defaultProfile}</option>)}</AppSelect></label>}
      {isProviderView && (detail ? <QuickProvider key={detail.connectionKey ?? detail.id} closeOptions={closeProviderOptions} provider={detail} settings={settings} now={now} detailed health={activeResult} retry={() => live.refresh(detail.connectionKey)} busy={detail.historyOnly ? activeResult?.historyLoading : activeResult?.quotaLoading} connectionError={activeResult?.error} reconnect={() => setView('connections')}/> : !live.loading && <div className="quick-empty"><p>{m.panel.notConnected}</p><button onClick={() => setView('connections')}>{m.panel.connectionOptions} <Icon name="arrow" size={14}/></button></div>)}
      {additionalSpec && <AdditionalProvider key={additionalSpec.id} closeOptions={closeProviderOptions} result={additionalActive ?? { id: additionalSpec.id, label: additionalNavigation.find(connection => connection.id === additionalSpec.id)?.label ?? additionalSpec.name, loading: true }} settings={settings} now={now} detailed retry={() => additional.refresh(additionalId)}/>}
      {view === 'costs' && <>
        <section className="quick-cost" aria-label={m.panel.costs.label}>
          <div className="quick-tabs" role="group" aria-label={m.panel.costs.ranges}>{(['Today', 'Yesterday', '30 Days'] as const).map(value => <button key={value} aria-pressed={range === value} className={range === value ? 'selected' : ''} onClick={() => setRange(value)}>{rangeName(value)}</button>)}</div>
          {pricedCosts.length > 0 ?
            <div className="quick-cost-total" role="group" aria-label={(settings.demo ? m.panel.costs.simulatedTotal : m.panel.costs.estimatedTotal)(rangeName(range), money(total))}>
              <div className="quick-cost-label"><span>{settings.demo ? m.panel.costs.sampleSpending : m.panel.costs.estimatedValue}</span><span>USD</span></div>
              <strong className="quick-cost-amount">{money(total)}</strong>
              <p>{costs.length > pricedCosts.length ? m.panel.costs.pricedOnly : total === 0 ? m.panel.costs.noPricedUsage : settings.demo ? m.panel.costs.illustrative : m.panel.costs.fromTokens}</p>
            </div>
            : <div className="quick-cost-empty"><Icon name="info" size={19}/><p>{settings.demo ? m.panel.costs.previewEmpty : <><span>{m.panel.costs.noValueYet}</span><small>{m.panel.costs.needsPrices}</small></>}</p></div>}
          {costs.length > 0 && <div className="quick-cost-breakdown"><h2>{m.panel.costs.byProvider}</h2><ul className="quick-cost-legend">{costs.map(provider => <li key={provider.key}>
              <ProviderLogo id={provider.id} size={20}/><span className="quick-cost-provider"><span title={provider.name}>{provider.name}</span>{provider.note && <small>{provider.note}</small>}{showCoverage && provider.label && <small>{provider.label}</small>}</span><strong>{provider.cost === null ? provider.status : money(provider.cost)}</strong>
            </li>)}</ul></div>
          }
        </section>
        <p className="quick-info quick-cost-disclaimer">{settings.demo ? m.panel.costs.sampleDisclaimer : m.panel.costs.disclaimer}</p>
        {!!additionalNavigation.length && <p className="quick-info">{m.panel.costs.additionalNote}</p>}
        {!settings.demo && unpriced > 0 && <p className="quick-info quick-cost-notes">{m.panel.costs.excludesUnpriced(count(unpriced))}</p>}
        {costs.map(provider => <UnpricedModels key={provider.key} models={provider.unpricedModels} account={provider.name}/>)}
        {rateDates.map(date => <p key={date} className="quick-info">{m.provider.history.ratesUpdated(formatDay(date, true))}</p>)}
      </>}
      <CredentialRecovery settings={settings} update={updateSettings} visible={view === 'connections'}/>
      {view === 'connections' && <>{discovery.checking && <p className="quick-info" role="status">{m.panel.checkingLocal}</p>}{discovery.error && <p className="quick-info" role="status">{nativeText(discovery.error)}</p>}<QuickConnections settings={settings} update={updateSettings} results={live.results} onTokenChange={live.tokenChanged}/><AdditionalConnections settings={settings} update={updateSettings} results={additional.results} refresh={additional.tokenChanged}/></>}
      {view === 'settings' && <QuickSettings additional={additional.results} connectedAdditional={connectedAdditional} notifications={notifications} shortcut={shortcut} settings={settings} update={updateSettings} catalog={catalog} providers={providers} connect={() => setView('connections')}/>}
      {view === 'help' && <section className="quick-help"><div className="quick-help-intro"><Mark size={52}/><h2>{m.panel.help.titleLine1}<br/>{m.panel.help.titleLine2}</h2></div><p className="quick-help-lede">{m.panel.help.lede}</p><div className="quick-help-section"><h3>{m.panel.help.connectHeading}</h3><p>{m.panel.help.connectBody}</p><button className="quick-help-link" onClick={() => setView('connections')}>{m.panel.help.manageConnections} <Icon name="arrow" size={14}/></button></div><DiagnosticTools settings={settings} core={live.results} additional={additional.results}/><div className="quick-help-section quick-help-legal"><p>{m.panel.help.versionLine(`${APP_VERSION} (${BUILD_ID})`, import.meta.env.DEV)}</p><NotAffiliated/><div className="quick-help-actions"><button className="quick-help-link" onClick={() => setDialog('license')}>{m.panel.help.viewLicense}</button><button className="quick-help-link quick-help-quiet" onClick={() => setDialog('reset')}>{m.panel.help.resetPreferences}</button></div></div></section>}
      {failures.filter(result => !(isProviderView && detail && result.key === detail.connectionKey)).map(result => <p className="quick-info" role="status" key={result.key}>{result.loading && !result.provider ? m.panel.readingProvider(`${providerNames[result.id]}${result.label ? ` · ${connectionLabel(result.label)}` : ''}`) : `${providerNames[result.id]}${result.label ? ` · ${connectionLabel(result.label)}` : ''}: ${nativeText(result.error)}`}</p>)}
      {message && <p role="status" className="quick-info">{message}</p>}
    </div></div><footer className="quick-footer"><button className="quick-version" aria-label={m.panel.footer.options(APP_VERSION)} title={m.panel.footer.optionsTitle} ref={optionsButton} aria-haspopup="menu" aria-expanded={options} aria-controls="quick-options" onClick={() => setOptions(value => !value)}><Mark size={17}/>MeterLuma {APP_VERSION}<Icon name="chevron" size={11}/></button><button className="quick-update" data-current={!settings.demo && (detail ? !detail.cached && !detail.quotaLoading && visibleMetrics(detail, now).length > 0 : !!additionalActive?.snapshot && !additionalActive.snapshot.cached && !additionalActive.loading && !additionalActive.error)} aria-label={m.panel.footer.nextUpdateLabel(nextRefresh)} disabled={live.loading || additional.loading} title={m.panel.footer.updateTitle(updateHint)} onClick={refresh}>{m.panel.footer.nextUpdate(nextRefresh)}</button></footer></div>
    {options && <div id="quick-options" className="quick-options" role="menu" aria-label={m.panel.menu.label} ref={optionsMenu} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); setOptions(false); optionsButton.current?.focus(); }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault(); const buttons = Array.from(optionsMenu.current?.querySelectorAll<HTMLButtonElement>('button') ?? []); const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }
    }}><button role="menuitem" onClick={refresh}><Icon name="refresh" size={15}/>{m.panel.menu.refreshNow}</button><button role="menuitem" onClick={() => show('connections')}><Icon name="link" size={15}/>{m.panel.pages.connections}</button><button role="menuitem" onClick={() => show('settings')}><Icon name="settings" size={15}/>{m.panel.pages.settings}</button><button role="menuitem" onClick={() => { setOptions(false); if (isTauri()) void invoke('open_provider_page', { providerId: 'meterluma', page: 'repository' }).catch(() => setMessage(m.panel.messages.repositoryFailed)); else window.open('https://github.com/youssefrigale/MeterLuma', '_blank', 'noopener,noreferrer'); }}><Icon name="external" size={15}/>{m.panel.menu.github}</button>{isTauri() && <><hr/><button role="menuitem" onClick={() => void invoke('quit_app').catch(() => setMessage(m.panel.messages.quitFailed))}><Icon name="quit" size={15}/>{m.panel.menu.quit}</button></>}</div>}
    {dialog === 'license' && <Modal title={m.panel.license.title} onClose={() => setDialog(null)}><p className="modal-intro">{m.panel.license.intro}</p><LegalMaterials/><button className="button primary full-width" onClick={() => setDialog(null)}>{m.common.done}</button></Modal>}
    {dialog === 'reset' && <Modal title={m.panel.reset.title} onClose={() => setDialog(null)}><p className="modal-intro">{m.panel.reset.intro}</p><div className="legal-buttons dialog-actions"><button className="button primary" onClick={resetDisplay}>{m.panel.reset.confirm}</button><button className="button" onClick={() => setDialog(null)}>{m.common.cancel}</button></div></Modal>}
  </main>;
}
