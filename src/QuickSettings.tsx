import { useEffect, useState, type RefObject } from 'react';
import { ProviderLogo } from './ProviderLogo';
import { AdditionalLogo } from './additional/AdditionalLogo';
import { AppSelect } from './AppSelect';
import { TrayPinSettings } from './TrayPinSettings';
import { additionalProvider, type AdditionalConnection, type AdditionalResult } from './additional/model';
import { DEMO_AVAILABLE, type Provider, type Settings } from './model';
import { Icon } from './icons';
import { ActivityTools } from './ActivityTools';
import { AlertSettings } from './Alerts';
import { PreferenceTransfer } from './PreferenceTransfer';
import { DesktopPreferences } from './DesktopPreferences';
import { PanelShortcutSettings } from './PanelShortcutSettings';
import type { usePanelShortcut } from './usePanelShortcut';
import { PinnedPanelSettings } from './PinnedPanelSettings';
import { NotificationSettings } from './NotificationSettings';
import { OverviewLayoutSettings } from './OverviewLayoutSettings';
import type { useUsageNotifications } from './useUsageNotifications';
import { languages, m, resolveLanguage, type LanguageSetting } from './i18n';

const groups = ['general', 'usage', 'providers', 'tools'] as const;
type Group = typeof groups[number];

export function SettingsNavigation({ scroll }: { scroll: RefObject<HTMLDivElement | null> }) {
  const [current, setCurrent] = useState<Group>('general');
  useEffect(() => {
    const panel = scroll.current!;
    const sections = groups.map(group => panel.querySelector<HTMLElement>(`#settings-${group}`)!);
    function trackSection() {
      const top = panel.getBoundingClientRect().top + 24;
      const atEnd = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1;
      const index = sections.filter(section => section.getBoundingClientRect().top <= top).length - 1;
      setCurrent(atEnd ? 'tools' : groups[Math.max(0, index)]);
    }
    const observer = new ResizeObserver(trackSection);
    sections.forEach(section => observer.observe(section));
    panel.addEventListener('scroll', trackSection);
    return () => {
      panel.removeEventListener('scroll', trackSection);
      observer.disconnect();
    };
  }, [scroll]);

  function jump(group: Group) {
    const section = scroll.current!.querySelector<HTMLElement>(`#settings-${group}`)!;
    section.scrollIntoView({ block: 'start' });
    section.focus({ preventScroll: true });
  }

  return <nav className="settings-jumps quick-tabs" aria-label={m.panel.pages.settings}>
    {groups.map(group => <button key={group} aria-current={group === current ? 'location' : undefined}
      aria-controls={`settings-${group}`} onClick={() => jump(group)}>{m.settings.groups[group]}</button>)}
  </nav>;
}

export function QuickSettings({ additional, connectedAdditional, settings, update, catalog, providers, connect, shortcut, notifications }: { additional: AdditionalResult[]; connectedAdditional: AdditionalConnection[]; notifications: ReturnType<typeof useUsageNotifications>; shortcut: ReturnType<typeof usePanelShortcut>; settings: Settings; update: (value: Partial<Settings>) => boolean; catalog: Provider[]; providers: Provider[]; connect: () => void }) {
  function reorder(index: number, direction: number) {
    const order = [...settings.providerOrder];
    [order[index], order[index + direction]] = [order[index + direction], order[index]];
    update({ providerOrder: order });
  }
  function setAdditionalVisibility(id: string, enabled: boolean) {
    update({ additionalConnections: settings.additionalConnections?.map(connection => connection.id === id ? { ...connection, enabled } : connection) });
  }
  const systemName = languages.find(language => language.id === resolveLanguage('system').id)!.name;
  return <div className="quick-settings">
    <div className="settings-group" id="settings-general" tabIndex={-1} role="group" aria-label={m.settings.groups.general}>
      <section className="settings-appearance"><h2>{m.settings.appearance.heading}</h2><p>{m.settings.appearance.description}</p><div className="quick-choice">{(['system', 'light', 'dark'] as const).map(theme => <button key={theme} aria-label={m.settings.appearance[`${theme}Label`]} aria-pressed={settings.theme === theme} onClick={() => update({ theme })}><Icon name={theme === 'system' ? 'monitor' : theme === 'light' ? 'sun' : 'moon'} size={15}/><span>{m.settings.appearance[theme]}</span></button>)}</div></section>
      <section className="quick-language"><h2>{m.common.language.heading}</h2><p>{m.common.language.description}</p><div className="feature-form"><AppSelect aria-label={m.common.language.heading} value={settings.language ?? 'system'} onValueChange={value => update({ language: value as LanguageSetting })}><option value="system">{m.common.language.systemWith(systemName)}</option>{languages.map(language => <option key={language.id} value={language.id} lang={language.id}>{language.name}</option>)}</AppSelect></div></section>
      <DesktopPreferences/>
      <PinnedPanelSettings/>
      <PanelShortcutSettings shortcut={shortcut}/>
    </div>
    <div className="settings-group" id="settings-usage" tabIndex={-1} role="group" aria-label={m.settings.groups.usage}>
      <section><h2>{m.settings.refresh.heading}</h2><p>{m.settings.refresh.description}</p><div className="quick-choice">{[5, 15, 30, 60].map(minutes => <button key={minutes} aria-pressed={settings.refreshMinutes === minutes} onClick={() => update({ refreshMinutes: minutes })}>{minutes === 60 ? m.settings.refresh.hour : m.settings.refresh.minutes(minutes)}</button>)}</div></section>
      <section><h2>{m.settings.usageMode.heading}</h2><p>{m.settings.usageMode.description}</p><div className="quick-choice">{[true, false].map(remaining => <button key={String(remaining)} aria-pressed={settings.remaining === remaining} onClick={() => update({ remaining })}>{remaining ? m.settings.usageMode.left : m.settings.usageMode.used}</button>)}</div></section>
      <section><h2>{m.settings.trayMetric.heading}</h2><p>{m.settings.trayMetric.description}</p><div className="quick-choice">{(['session','weekly','lowest'] as const).map(trayMetric=><button key={trayMetric} aria-pressed={(settings.trayMetric ?? 'session')===trayMetric} onClick={()=>update({trayMetric})}>{trayMetric==='session'?m.settings.trayMetric.session:trayMetric==='weekly'?m.settings.trayMetric.weekly:m.settings.trayMetric.lowest}</button>)}</div></section>
      <section className="quick-menu-bar-providers"><h2>{m.settings.trayProviders.heading}</h2><p>{m.settings.trayProviders.description}</p><div className="quick-choice">{([1, 3, 5] as const).map(trayProviders => <button key={trayProviders} aria-pressed={(settings.trayProviders ?? 1) === trayProviders} onClick={() => update({ trayProviders })}>{trayProviders === 1 ? m.settings.trayProviders.one : m.settings.trayProviders.upTo(trayProviders)}</button>)}</div></section>
      <TrayPinSettings settings={settings} update={update} providers={providers} additional={additional}/>
      <section><h2>{m.settings.projection.heading}</h2><label className="quick-check"><input type="checkbox" checked={settings.pacing === true} onChange={()=>update({pacing:!settings.pacing})}/>{m.settings.projection.toggle}</label><p>{m.settings.projection.description}</p></section>
      <section><h2>{m.settings.resetTimers.heading}</h2><p>{m.settings.resetTimers.description}</p><div className="quick-choice">{(['relative', 'absolute'] as const).map(resetStyle => <button key={resetStyle} aria-pressed={settings.resetStyle === resetStyle} onClick={() => update({ resetStyle })}>{resetStyle === 'relative' ? m.settings.resetTimers.relative : m.settings.resetTimers.absolute}</button>)}</div></section>
      <section><h2>{m.settings.timeFormat.heading}</h2><div className="quick-choice">{(['auto', '12', '24'] as const).map(timeFormat => <button key={timeFormat} aria-pressed={settings.timeFormat === timeFormat} onClick={() => update({ timeFormat })}>{timeFormat === 'auto' ? m.settings.timeFormat.auto : m.settings.timeFormat.hours(timeFormat)}</button>)}</div></section>
    </div>
    <div className="settings-group" id="settings-providers" tabIndex={-1} role="group" aria-label={m.settings.groups.providers}>
      <section><h2>{m.settings.providers.heading}</h2><p>{m.settings.providers.description}</p><div className="quick-provider-settings">{settings.providerOrder.map((id, index) => {
        const provider = catalog.find(provider => provider.id === id)!;
        return <div key={id}><label><input type="checkbox" checked={settings.enabled.includes(id)} onChange={() => update({ enabled: settings.enabled.includes(id) ? settings.enabled.filter(value => value !== id) : [...settings.enabled, id] })}/><ProviderLogo id={id} size={18}/><span>{provider.name}</span></label><button aria-label={m.settings.providers.moveUp(provider.name)} disabled={index === 0} onClick={() => reorder(index, -1)}><Icon name="up" size={19}/></button><button aria-label={m.settings.providers.moveDown(provider.name)} disabled={index === settings.providerOrder.length - 1} onClick={() => reorder(index, 1)}><Icon name="down" size={19}/></button></div>;
      })}{connectedAdditional.map(connection => <div key={connection.id}><label>
        <input type="checkbox" checked={connection.enabled !== false} onChange={event => setAdditionalVisibility(connection.id, event.target.checked)}/>
        <AdditionalLogo id={connection.id}/><span>{additionalProvider(connection.id)!.name}</span>
      </label></div>)}</div><button className="quick-text-button" onClick={connect}>{m.settings.providers.manageConnections} <Icon name="arrow" size={14}/></button><p className="quick-info">{m.settings.providers.more}</p></section>
      <section><h2>{m.settings.spacing.heading}</h2><label className="quick-check"><input type="checkbox" checked={settings.compactOverview === true} onChange={()=>update({compactOverview:!settings.compactOverview})}/>{m.settings.spacing.toggle}</label><p>{m.settings.spacing.description}</p></section>
      <OverviewLayoutSettings settings={settings} update={update}/>
    </div>
    <div className="settings-group" id="settings-tools" tabIndex={-1} role="group" aria-label={m.settings.groups.tools}>
      <ActivityTools settings={settings} providers={providers} update={update}/>
      <AlertSettings settings={settings} update={update} providers={providers} additional={additional}/>
      <NotificationSettings notifications={notifications}/>
      <PreferenceTransfer settings={settings} update={update}/>
      {DEMO_AVAILABLE && <section><h2>{m.settings.demo.heading}</h2><label className="quick-check"><input type="checkbox" checked={settings.demo} onChange={() => update({ demo: !settings.demo })}/>{m.settings.demo.toggle}</label><p>{m.settings.demo.description}</p></section>}
    </div>
  </div>;
}
