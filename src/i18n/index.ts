// Interface language. Pure module (navigator and document are touched only inside functions), so Node-side
// tests can import formatting code. `m` is a live binding: read it at render time, never copy it into a
// module-level constant.
import { setLocale } from './runtime';
import { en, type Messages } from './en';
export type Language = 'en' | 'fr' | 'ar' | 'es' | 'ja' | 'pt-BR' | 'de';
export type LanguageSetting = 'system' | Language;
// Each language is listed under its own name, so people can find theirs whatever is showing.
export const languages: readonly { id: Language; name: string; locale: string; rtl?: true }[] = [
  { id: 'en', name: 'English', locale: 'en-US' },
  { id: 'fr', name: 'Français', locale: 'fr-FR' },
  { id: 'ar', name: 'العربية', locale: 'ar', rtl: true },
  { id: 'es', name: 'Español', locale: 'es-ES' },
  { id: 'ja', name: '日本語', locale: 'ja-JP' },
  { id: 'pt-BR', name: 'Português (Brasil)', locale: 'pt-BR' },
  { id: 'de', name: 'Deutsch', locale: 'de-DE' },
];
export const isLanguageSetting = (value: unknown): value is LanguageSetting => value === 'system' || languages.some(language => language.id === value);

type Catalog = { messages: Messages; native: Record<string, string> };
const catalogs = new Map<Language, Catalog>([['en', { messages: en, native: {} }]]);
const loaders = {
  'fr': () => import('./fr').then(module => ({ messages: module.fr, native: module.native })),
  'ar': () => import('./ar').then(module => ({ messages: module.ar, native: module.native })),
  'es': () => import('./es').then(module => ({ messages: module.es, native: module.native })),
  'ja': () => import('./ja').then(module => ({ messages: module.ja, native: module.native })),
  'pt-BR': () => import('./pt-BR').then(module => ({ messages: module.ptBR, native: module.native })),
  'de': () => import('./de').then(module => ({ messages: module.de, native: module.native })),
};

export async function loadLanguage(id: Language) {
  if (id !== 'en' && !catalogs.has(id)) catalogs.set(id, await loaders[id]());
}

export let m: Messages = en;
export let language: Language = 'en';

const primary = (tag: string) => tag.toLowerCase().split(/[-_]/)[0];
// The first system language MeterLuma has, with the system tag kept for regional formats (fr-CA, es-MX).
export function systemLanguage(tags: readonly string[]): { id: Language; tag: string } | undefined {
  for (const tag of tags) {
    const match = languages.find(language => primary(language.id) === primary(tag));
    if (match) return { id: match.id, tag: match.id === 'pt-BR' ? 'pt-BR' : tag };
  }
}

function regionOf(tag: string | undefined) {
  if (!tag) return undefined;
  try { const locale = new Intl.Locale(tag); return locale.region ?? locale.maximize().region; } catch { return undefined; }
}

// The Intl locale for a language. When the system speaks it, its regional variant (fr-CA, es-MX); otherwise the
// language with the system's region, as macOS does for a per-app language (English in Germany is en-DE: 24-hour
// time, day-month dates). Brazilian Portuguese is a regional choice of its own. Arabic keeps Western digits,
// matching the menu bar and provider readings.
export function localeFor(id: Language, tags: readonly string[]) {
  const fallback = languages.find(language => language.id === id)!.locale;
  const same = tags.find(tag => primary(tag) === primary(id));
  const region = regionOf(tags[0]);
  const tag = id === 'pt-BR' ? fallback : same ?? (region ? `${primary(id)}-${region}` : fallback);
  try { return new Intl.Locale(tag, id === 'ar' ? { numberingSystem: 'latn' } : {}).toString(); }
  catch { return fallback; }
}

const browserLanguages = () => typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language].filter(Boolean);

export function resolveLanguage(setting: LanguageSetting = 'system', tags: readonly string[] = browserLanguages()) {
  const id = setting === 'system' ? systemLanguage(tags)?.id ?? 'en' : setting;
  return { id, locale: localeFor(id, tags), rtl: languages.find(language => language.id === id)!.rtl === true };
}

// Switches every message, number and date to the chosen language. Safe to call on each render.
export function applyLanguage(setting: LanguageSetting = 'system', tags: readonly string[] = browserLanguages()) {
  const resolved = resolveLanguage(setting, tags);
  const catalog = catalogs.get(resolved.id);
  if (!catalog) return false;
  language = resolved.id;
  m = catalog.messages;
  setLocale(resolved.locale);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = resolved.id;
    document.documentElement.dir = resolved.rtl ? 'rtl' : 'ltr';
  }
  return true;
}

// Text produced by the native app or the provider catalog (usage windows, provider errors, descriptions)
// arrives in English. Known strings are translated; anything new is shown as received.
export function nativeText(text: string): string;
export function nativeText(text: string | null | undefined): string | undefined;
export function nativeText(text: string | null | undefined) {
  if (text === null || text === undefined) return undefined;
  return catalogs.get(language)?.native[text] ?? text;
}
