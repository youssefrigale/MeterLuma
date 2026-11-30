import { num } from '../runtime';
import type { Messages } from '../en';

export const common: Messages['common'] = {
  refresh: '更新',
  retry: '再試行',
  cancel: 'キャンセル',
  done: '完了',
  unavailable: '利用不可',
  reading: '読み込み中…',
  duration: {
    daysHours: (days: number, hours: number) => `${num(days)}日${num(hours)}時間`,
    hoursMinutes: (hours: number, minutes: number) => `${num(hours)}時間${num(minutes)}分`,
    minutes: (minutes: number) => `${num(minutes)}分`,
  },
  units: {
    days: (count: number) => `${num(count)}日`,
    hours: (count: number) => `${num(count)}時間`,
    minutes: (count: number) => `${num(count)}分`,
    seconds: (count: number) => `${num(count)}秒`,
    tokens: (count: number, formatted: string) => `${formatted}トークン`,
  },
  reset: {
    unavailable: 'リセット時刻不明',
    due: 'リセット時刻到来',
    dueRefresh: 'リセット時刻到来 · 更新で反映',
    at: (time: string) => `${time}にリセット`,
    in: (duration: string) => `${duration}後にリセット`,
  },
  percentLeft: (percent: string) => `残り${percent}%`,
  percentUsed: (percent: string) => `${percent}%使用済み`,
  cachedSuffix: '（キャッシュ）',
  lastDays: (count: number) => `過去${num(count)}日間`,
  since: (day: string) => `${day}以降`,
  subscriptionPlan: 'サブスクリプション',
  notAffiliated: 'MeterLuma は Anthropic、OpenAI、Anysphere（Cursor）とは提携しておらず、これらの企業による承認も受けていません。',
  cursorUnofficial: 'ドキュメント化されていない Cursor のエンドポイントを使用しています。このエンドポイントは Cursor の承認を受けておらず、予告なく変更されたり使用できなくなったりする場合があります。',
  unofficial: '非公式',
  claudeLocal: 'MeterLuma は Claude Code のローカルログからトークン数を読み取ります。Claude のサインイン情報は読み取らず、Anthropic にも接続しません。',
  claudeLive: 'MeterLuma は、Claude Code の macOS キーチェーン項目または選択したプロファイルの資格情報ファイルからアクセストークンを読み取り、api.anthropic.com にのみ送信します。トークンは設定、ログ、エクスポートには含まれません。macOS では、アクセスの有効期限が切れると MeterLuma が Claude Code を自動的に起動し、サインインを更新します。プロンプトは送信されません。トークンのローテーションと保存は Claude Code が管理します。',
  language: {
    heading: '言語',
    description: 'ここで言語を選択しない限り、MeterLuma はシステムの言語に従います。',
    system: 'システムの言語',
    systemWith: (name: string) => `システムの言語（${name}）`,
  },
};
