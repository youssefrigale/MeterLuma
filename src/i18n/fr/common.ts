import { num, plural } from '../runtime';
import type { Messages } from '../en';

export const common: Messages['common'] = {
  refresh: 'Actualiser',
  retry: 'Réessayer',
  cancel: 'Annuler',
  done: 'Terminé',
  unavailable: 'Indisponible',
  reading: 'Lecture…',
  duration: {
    daysHours: (days: number, hours: number) => `${num(days)} j ${num(hours)} h`,
    hoursMinutes: (hours: number, minutes: number) => `${num(hours)} h ${num(minutes)} min`,
    minutes: (minutes: number) => `${num(minutes)} min`,
  },
  units: {
    days: (count: number) => plural(count, { one: `${num(count)} jour`, many: `${num(count)} de jours`, other: `${num(count)} jours` }),
    hours: (count: number) => plural(count, { one: `${num(count)} heure`, many: `${num(count)} d’heures`, other: `${num(count)} heures` }),
    minutes: (count: number) => plural(count, { one: `${num(count)} minute`, many: `${num(count)} de minutes`, other: `${num(count)} minutes` }),
    seconds: (count: number) => plural(count, { one: `${num(count)} seconde`, many: `${num(count)} de secondes`, other: `${num(count)} secondes` }),
    tokens: (count: number, formatted: string) => plural(count, { one: `${formatted} token`, many: `${formatted} de tokens`, other: `${formatted} tokens` }),
  },
  reset: {
    unavailable: 'Heure de réinitialisation indisponible',
    due: 'Réinitialisation attendue',
    dueRefresh: 'Réinitialisation attendue · actualisez pour mettre à jour',
    at: (time: string) => `Réinitialisation le ${time}`,
    in: (duration: string) => `Réinitialisation dans ${duration}`,
  },
  percentLeft: (percent: string) => `${percent} % restants`,
  percentUsed: (percent: string) => `${percent} % utilisés`,
  cachedSuffix: ' (en cache)',
  lastDays: (count: number) => plural(count, { one: 'Dernier jour', many: `${num(count)} derniers jours`, other: `${num(count)} derniers jours` }),
  since: (day: string) => `Depuis le ${day}`,
  subscriptionPlan: 'Abonnement',
  notAffiliated: 'MeterLuma n’est ni affilié à Anthropic, OpenAI ou Anysphere (Cursor), ni approuvé par ces sociétés.',
  cursorUnofficial: 'Utilise un point de terminaison Cursor non documenté, non approuvé par Cursor, qui peut changer ou cesser de fonctionner sans préavis.',
  unofficial: 'Non officiel',
  claudeLocal: 'MeterLuma lit le nombre de tokens dans les journaux locaux de Claude Code. Il ne lit pas les identifiants Claude et ne contacte pas Anthropic.',
  claudeLive: 'MeterLuma lit le jeton d’accès dans l’entrée du trousseau macOS de Claude Code ou dans le fichier d’identifiants du profil sélectionné, et ne l’envoie qu’à api.anthropic.com. Les jetons ne figurent jamais dans les réglages, les journaux ni les exports. Sur macOS, MeterLuma lance automatiquement Claude Code à l’expiration de l’accès afin de renouveler votre connexion. Aucun prompt n’est envoyé ; Claude Code gère la rotation et le stockage des jetons.',
  language: {
    heading: 'Langue',
    description: 'MeterLuma suit la langue de votre système, sauf si vous en choisissez une ici.',
    system: 'Langue du système',
    systemWith: (name: string) => `Langue du système (${name})`,
  },
};
