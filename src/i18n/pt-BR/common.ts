import { num, plural } from '../runtime';
import type { Messages } from '../en';

export const common: Messages['common'] = {
  refresh: 'Atualizar',
  retry: 'Tentar de novo',
  cancel: 'Cancelar',
  done: 'Concluído',
  unavailable: 'Indisponível',
  reading: 'Lendo…',
  duration: {
    daysHours: (days: number, hours: number) => `${num(days)}d ${num(hours)}h`,
    hoursMinutes: (hours: number, minutes: number) => `${num(hours)}h ${num(minutes)}min`,
    minutes: (minutes: number) => `${num(minutes)}min`,
  },
  units: {
    days: (count: number) => plural(count, { one: `${num(count)} dia`, other: `${num(count)} dias` }),
    hours: (count: number) => plural(count, { one: `${num(count)} hora`, other: `${num(count)} horas` }),
    minutes: (count: number) => plural(count, { one: `${num(count)} minuto`, other: `${num(count)} minutos` }),
    seconds: (count: number) => plural(count, { one: `${num(count)} segundo`, other: `${num(count)} segundos` }),
    tokens: (count: number, formatted: string) => plural(count, { one: `${formatted} token`, other: `${formatted} tokens` }),
  },
  reset: {
    unavailable: 'Horário de renovação indisponível',
    due: 'Renovação pendente',
    dueRefresh: 'Renovação pendente · atualize para ver',
    at: (time: string) => `Renova em ${time}`,
    in: (duration: string) => `Renova em ${duration}`,
  },
  percentLeft: (percent: string) => `${percent}% restante`,
  percentUsed: (percent: string) => `${percent}% usado`,
  cachedSuffix: ' (em cache)',
  lastDays: (count: number) => plural(count, { one: `Último ${num(count)} dia`, other: `Últimos ${num(count)} dias` }),
  since: (day: string) => `Desde ${day}`,
  subscriptionPlan: 'Assinatura',
  notAffiliated: 'O MeterLuma não tem vínculo com a Anthropic, a OpenAI ou a Anysphere (Cursor) nem é endossado por elas.',
  cursorUnofficial: 'Usa um endpoint não documentado do Cursor, que não é endossado pelo Cursor e pode mudar ou parar de funcionar sem aviso.',
  unofficial: 'Não oficial',
  claudeLocal: 'O MeterLuma lê as contagens de tokens nos logs locais do Claude Code. Ele não lê o login do Claude nem se comunica com a Anthropic.',
  claudeLive: 'O MeterLuma lê o token de acesso no item do Claude Code nas Chaves do macOS ou no arquivo de credenciais do perfil selecionado e o envia somente para api.anthropic.com. Os tokens ficam fora das configurações, dos logs e das exportações. No macOS, o MeterLuma inicia o Claude Code automaticamente quando o acesso expira, para que ele possa renovar seu login. Nenhum prompt é enviado; o Claude Code gerencia a rotação e o armazenamento dos tokens.',
  language: {
    heading: 'Idioma',
    description: 'O MeterLuma segue o idioma do sistema, a menos que você escolha outro aqui.',
    system: 'Idioma do sistema',
    systemWith: (name: string) => `Idioma do sistema (${name})`,
  },
};
