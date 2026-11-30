// Display-locale state shared by every message catalog. No DOM or import.meta here, so Node-side
// tests can import any module that formats text.
let current = 'en-US';
const pluralRules = new Map<string, Intl.PluralRules>();

export function setLocale(tag: string) { current = tag; }
// The BCP 47 tag used for numbers, dates and plural rules, for example 'fr-FR' or 'ar-u-nu-latn'.
export const activeLocale = () => current;

export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
// Picks the form for count under the active language's plural rules (Arabic has six, Japanese one).
export function plural(count: number, forms: PluralForms) {
  let rules = pluralRules.get(current);
  if (!rules) { rules = new Intl.PluralRules(current); pluralRules.set(current, rules); }
  return forms[rules.select(count)] ?? forms.other;
}

// Money in the active locale: $4.26, 4,26 $US, US$ 4,26. In Arabic a symbol with Latin letters (US$) is isolated,
// otherwise right-to-left layout moves its $ to the wrong side ($US).
export function currency(value: number, code: string, options: Intl.NumberFormatOptions = {}) {
  const parts = new Intl.NumberFormat(current, { style: 'currency', currency: code, ...options }).formatToParts(value);
  return parts.map(part => part.type === 'currency' && current.startsWith('ar') && /[A-Za-z]/.test(part.value) ? `\u2066${part.value}\u2069` : part.value).join('');
}

// Joins sentences into a paragraph. Japanese sentences end in 。 and take no space between them.
export const sentences = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(current.startsWith('ja') ? '' : ' ');

// A number in the active locale, for example 1,234.5 in English or 1 234,5 in French.
export const num = (value: number, options?: Intl.NumberFormatOptions) => value.toLocaleString(current, options);
