import { Icon } from './icons';
import { AppSelect } from './AppSelect';
import { isTauri } from '@tauri-apps/api/core';
import type { useUsageNotifications } from './useUsageNotifications';
import type { NotificationPreferences } from './notificationPreferences';
import { m } from './i18n';

export function NotificationSettings({ notifications }: { notifications: ReturnType<typeof useUsageNotifications> }) {
  const { preferences, permission, busy, error, testState } = notifications;
  const unavailable = !isTauri() || permission === 'unsupported' || permission === 'unavailable' || permission === undefined;
  const text = m.settings.notifications;
  const state = !isTauri() ? text.unsupported : permission === 'unavailable' || permission === 'unsupported' ? text.unavailable : permission === 'authorized' ? text.allowed : permission === 'provisional' ? text.provisional : permission === 'denied' ? text.denied : permission === 'not_determined' ? text.notDetermined : text.checking;
  return <section aria-label={text.heading}><h2>{text.heading}</h2>
    <label className="quick-check"><input type="checkbox" checked={preferences.enabled} disabled={busy || unavailable && !preferences.enabled} onChange={() => void notifications.toggle()}/>{text.toggle}</label>
    <p>{text.intro(state)}</p>
    {preferences.enabled && <>
      {([['low', text.low], ['thresholds', text.thresholds], ['pace', text.pace]] as const).map(([key, label]) => <label key={key} className="quick-check"><input type="checkbox" checked={preferences[key]} disabled={busy} onChange={() => notifications.change({ [key]: !preferences[key] })}/>{label}</label>)}
      <div className="feature-form"><label>{text.remind}<AppSelect aria-label={text.remindLabel} value={preferences.resetMinutes} disabled={busy} onValueChange={value => notifications.change({ resetMinutes: Number(value) as NotificationPreferences['resetMinutes'] })}>{([[0, text.off], [10, m.common.units.minutes(10)], [60, m.common.units.hours(1)], [720, m.common.units.hours(12)], [1440, m.common.units.hours(24)]] as const).map(([minutes, label]) => <option key={minutes} value={minutes}>{label}</option>)}</AppSelect></label></div>
      <p>{text.details}</p>
    </>}
    {error && <p role="status">{error}</p>}
    {permission === 'denied' && <><p>{text.deniedHelp}</p><button className="quick-text-button" disabled={busy} onClick={() => void notifications.openSettings()}>{text.openSettings}</button></>}
    {isTauri() && <div className="notification-actions">
      <button type="button" className="quick-text-button notification-test" disabled={busy || unavailable || permission === 'denied' || testState === 'sent'} onClick={() => void notifications.sendTest()}>
        <span aria-live="polite">{testState === 'sending' ? text.sendingTest : testState === 'sent' ? text.testSent : text.sendTest}</span>
        <Icon name={testState === 'sent' ? 'check' : 'bell'} size={16}/>
      </button>
      {testState === 'failed' && permission !== 'denied' && <p role="status">{text.testFailed}</p>}
      <button className="quick-text-button" disabled={busy} onClick={() => void notifications.readPermission()}>{text.checkAgain}<Icon name="refresh" size={16}/></button>
      <details>
        <summary>{text.history}<Icon name="chevron" size={16}/></summary>
        <p>{text.historyDescription}</p>
        <button className="quick-text-button" disabled={busy} onClick={notifications.clearHistory}>{text.clearHistory}</button>
      </details>
    </div>}
  </section>;
}
