import { num, plural } from '../runtime';
import type { Messages } from '../en';

export const common: Messages['common'] = {
  refresh: 'Aktualisieren',
  retry: 'Erneut versuchen',
  cancel: 'Abbrechen',
  done: 'Fertig',
  unavailable: 'Nicht verfügbar',
  reading: 'Wird gelesen…',
  duration: {
    daysHours: (days: number, hours: number) => `${num(days)} T ${num(hours)} Std.`,
    hoursMinutes: (hours: number, minutes: number) => `${num(hours)} Std. ${num(minutes)} Min.`,
    minutes: (minutes: number) => `${num(minutes)} Min.`,
  },
  units: {
    days: (count: number) => plural(count, { one: `${num(count)} Tag`, other: `${num(count)} Tage` }),
    hours: (count: number) => plural(count, { one: `${num(count)} Stunde`, other: `${num(count)} Stunden` }),
    minutes: (count: number) => plural(count, { one: `${num(count)} Minute`, other: `${num(count)} Minuten` }),
    seconds: (count: number) => plural(count, { one: `${num(count)} Sekunde`, other: `${num(count)} Sekunden` }),
    tokens: (count: number, formatted: string) => plural(count, { one: `${formatted} Token`, other: `${formatted} Tokens` }),
  },
  reset: {
    unavailable: 'Reset-Zeit nicht verfügbar',
    due: 'Reset fällig',
    dueRefresh: 'Reset fällig · bitte aktualisieren',
    at: (time: string) => `Reset am ${time}`,
    in: (duration: string) => `Reset in ${duration}`,
  },
  percentLeft: (percent: string) => `${percent} % übrig`,
  percentUsed: (percent: string) => `${percent} % verbraucht`,
  cachedSuffix: ' (zwischengespeichert)',
  lastDays: (count: number) => plural(count, { one: `Letzter ${num(count)} Tag`, other: `Letzte ${num(count)} Tage` }),
  since: (day: string) => `Seit ${day}`,
  subscriptionPlan: 'Abonnement',
  notAffiliated: 'MeterLuma steht in keiner Verbindung zu Anthropic, OpenAI oder Anysphere (Cursor) und wird von diesen weder unterstützt noch empfohlen.',
  cursorUnofficial: 'Nutzt einen nicht dokumentierten Cursor-Endpunkt, der nicht von Cursor unterstützt wird und sich ohne Vorankündigung ändern oder nicht mehr funktionieren kann.',
  unofficial: 'Inoffiziell',
  claudeLocal: 'MeterLuma liest Token-Zahlen aus den lokalen Logs von Claude Code. Die Claude-Anmeldung wird nicht gelesen und Anthropic wird nicht kontaktiert.',
  claudeLive: 'MeterLuma liest das Zugriffstoken aus dem macOS-Schlüsselbundeintrag von Claude Code oder aus der Anmeldedatei des ausgewählten Profils und sendet es ausschließlich an api.anthropic.com. Tokens gelangen nicht in Einstellungen, Logs oder Exporte. Unter macOS startet MeterLuma Claude Code automatisch, wenn der Zugriff abläuft, damit Ihre Anmeldung erneuert werden kann. Es wird kein Prompt gesendet; Claude Code verwaltet Rotation und Speicherung der Tokens.',
  language: {
    heading: 'Sprache',
    description: 'MeterLuma verwendet Ihre Systemsprache, sofern Sie hier keine andere wählen.',
    system: 'Systemsprache',
    systemWith: (name: string) => `Systemsprache (${name})`,
  },
};
