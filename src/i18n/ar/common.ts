import { num, plural } from '../runtime';
import type { Messages } from '../en';

export const common: Messages['common'] = {
  refresh: 'تحديث',
  retry: 'إعادة المحاولة',
  cancel: 'إلغاء',
  done: 'تم',
  unavailable: 'غير متاح',
  reading: 'جارٍ القراءة…',
  duration: {
    daysHours: (days: number, hours: number) => `${num(days)}ي ${num(hours)}س`,
    hoursMinutes: (hours: number, minutes: number) => `${num(hours)}س ${num(minutes)}د`,
    minutes: (minutes: number) => `${num(minutes)}د`,
  },
  units: {
    days: (count: number) => plural(count, { zero: `${num(count)} يوم`, one: 'يوم واحد', two: 'يومان', few: `${num(count)} أيام`, many: `${num(count)} يومًا`, other: `${num(count)} يوم` }),
    hours: (count: number) => plural(count, { zero: `${num(count)} ساعة`, one: 'ساعة واحدة', two: 'ساعتان', few: `${num(count)} ساعات`, many: `${num(count)} ساعة`, other: `${num(count)} ساعة` }),
    minutes: (count: number) => plural(count, { zero: `${num(count)} دقيقة`, one: 'دقيقة واحدة', two: 'دقيقتان', few: `${num(count)} دقائق`, many: `${num(count)} دقيقة`, other: `${num(count)} دقيقة` }),
    seconds: (count: number) => plural(count, { zero: `${num(count)} ثانية`, one: 'ثانية واحدة', two: 'ثانيتان', few: `${num(count)} ثوانٍ`, many: `${num(count)} ثانية`, other: `${num(count)} ثانية` }),
    tokens: (count: number, formatted: string) => plural(count, { zero: `${formatted} رمز`, one: 'رمز واحد', two: 'رمزان', few: `${formatted} رموز`, many: `${formatted} رمزًا`, other: `${formatted} رمز` }),
  },
  reset: {
    unavailable: 'وقت إعادة الضبط غير متاح',
    due: 'حان موعد إعادة الضبط',
    dueRefresh: 'حان موعد إعادة الضبط · حدِّث للمتابعة',
    at: (time: string) => `يُعاد الضبط في ${time}`,
    in: (duration: string) => `يُعاد الضبط خلال ${duration}`,
  },
  percentLeft: (percent: string) => `${percent}% متبقية`,
  percentUsed: (percent: string) => `${percent}% مستخدمة`,
  cachedSuffix: ' (مخزّنة مؤقتًا)',
  lastDays: (count: number) => plural(count, { zero: `آخر ${num(count)} يوم`, one: 'آخر يوم', two: 'آخر يومين', few: `آخر ${num(count)} أيام`, many: `آخر ${num(count)} يومًا`, other: `آخر ${num(count)} يوم` }),
  since: (day: string) => `منذ ${day}`,
  subscriptionPlan: 'اشتراك',
  notAffiliated: 'MeterLuma غير تابع لشركة Anthropic أو OpenAI أو Anysphere (Cursor)، وغير معتمد منها.',
  cursorUnofficial: 'يستخدم نقطة نهاية غير موثّقة لدى Cursor، وهي غير معتمدة من Cursor وقد تتغير أو تتوقف عن العمل دون إشعار.',
  unofficial: 'غير رسمي',
  claudeLocal: 'يقرأ MeterLuma أعداد الرموز من ملفات السجل المحلية لـ Claude Code. ولا يقرأ بيانات تسجيل الدخول إلى Claude ولا يتصل بـ Anthropic.',
  claudeLive: 'يقرأ MeterLuma رمز الوصول من عنصر Claude Code في سلسلة المفاتيح على macOS أو من ملف بيانات الاعتماد للملف الشخصي المحدد، ولا يرسله إلا إلى api.anthropic.com. تبقى الرموز خارج الإعدادات وملفات السجل وملفات التصدير. على macOS، يشغّل MeterLuma تطبيق Claude Code تلقائيًا عند انتهاء صلاحية الوصول ليتمكن من تجديد تسجيل دخولك. لا تُرسل أي مطالبة؛ ويتولى Claude Code تدوير الرموز وتخزينها.',
  language: {
    heading: 'اللغة',
    description: 'يتبع MeterLuma لغة نظامك ما لم تختر لغة هنا.',
    system: 'لغة النظام',
    systemWith: (name: string) => `لغة النظام (${name})`,
  },
};
