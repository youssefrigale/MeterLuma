import { num, plural } from '../runtime';
import type { Messages } from '../en';

export const common: Messages['common'] = {
  refresh: 'Actualizar',
  retry: 'Reintentar',
  cancel: 'Cancelar',
  done: 'Listo',
  unavailable: 'No disponible',
  reading: 'Leyendo…',
  duration: {
    daysHours: (days: number, hours: number) => `${num(days)} d ${num(hours)} h`,
    hoursMinutes: (hours: number, minutes: number) => `${num(hours)} h ${num(minutes)} min`,
    minutes: (minutes: number) => `${num(minutes)} min`,
  },
  units: {
    days: (count: number) => plural(count, { one: `${num(count)} día`, other: `${num(count)} días` }),
    hours: (count: number) => plural(count, { one: `${num(count)} hora`, other: `${num(count)} horas` }),
    minutes: (count: number) => plural(count, { one: `${num(count)} minuto`, other: `${num(count)} minutos` }),
    seconds: (count: number) => plural(count, { one: `${num(count)} segundo`, other: `${num(count)} segundos` }),
    tokens: (count: number, formatted: string) => plural(count, { one: `${formatted} token`, many: `${formatted} de tokens`, other: `${formatted} tokens` }),
  },
  reset: {
    unavailable: 'Hora de restablecimiento no disponible',
    due: 'Restablecimiento pendiente',
    dueRefresh: 'Restablecimiento pendiente · actualizar',
    at: (time: string) => `Se restablece el ${time}`,
    in: (duration: string) => `Se restablece en ${duration}`,
  },
  percentLeft: (percent: string) => `${percent} % restante`,
  percentUsed: (percent: string) => `${percent} % usado`,
  cachedSuffix: ' (en caché)',
  lastDays: (count: number) => plural(count, { one: 'Último día', other: `Últimos ${num(count)} días` }),
  since: (day: string) => `Desde el ${day}`,
  subscriptionPlan: 'Suscripción',
  notAffiliated: 'MeterLuma no está afiliado a Anthropic, OpenAI ni Anysphere (Cursor), ni cuenta con su respaldo.',
  cursorUnofficial: 'Usa un endpoint no documentado de Cursor que Cursor no respalda y que puede cambiar o dejar de funcionar sin previo aviso.',
  unofficial: 'No oficial',
  claudeLocal: 'MeterLuma lee el recuento de tokens de los registros locales de Claude Code. No lee la sesión de Claude ni contacta con Anthropic.',
  claudeLive: 'MeterLuma lee el token de acceso de la entrada de Claude Code en el llavero de macOS o del archivo de credenciales del perfil seleccionado y lo envía solo a api.anthropic.com. Los tokens no se incluyen en los ajustes, los registros ni las exportaciones. En macOS, MeterLuma inicia Claude Code automáticamente cuando el acceso caduca para que pueda renovar tu sesión. No se envía ningún prompt; Claude Code gestiona la rotación y el almacenamiento de los tokens.',
  language: {
    heading: 'Idioma',
    description: 'MeterLuma usa el idioma del sistema, salvo que elijas otro aquí.',
    system: 'Idioma del sistema',
    systemWith: (name: string) => `Idioma del sistema (${name})`,
  },
};
