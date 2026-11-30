import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { nativeBridge, nativeCalls, LEGAL, SETTINGS_KEY } from './fixtures';
import { languages, type Language } from '../src/i18n';
import { en, type Messages } from '../src/i18n/en';
import { nativeStrings } from '../src/i18n/en/native';
import { fr, native as frNative } from '../src/i18n/fr';
import { ar, native as arNative } from '../src/i18n/ar';
import { es, native as esNative } from '../src/i18n/es';
import { ja, native as jaNative } from '../src/i18n/ja';
import { ptBR, native as ptBRNative } from '../src/i18n/pt-BR';
import { de, native as deNative } from '../src/i18n/de';

const catalogs: Record<Language, Messages> = { en, fr, ar, es, ja, 'pt-BR': ptBR, de };
const natives = { fr: frNative, ar: arNative, es: esNative, ja: jaNative, 'pt-BR': ptBRNative, de: deNative };
const pages = ['overview', 'costs', 'connections', 'settings', 'help'] as const;
const translated = languages.filter(language => language.id !== 'en');

async function demo(page: Page, language?: Language) {
  await page.addInitScript(language => {
    if (!localStorage.getItem('meterluma.settings.v2')) localStorage.setItem('meterluma.settings.v2', JSON.stringify({ demo: true, ...(language ? { language } : {}) }));
  }, language);
  await page.goto('/');
}
const open = (page: Page, catalog: Messages, view: typeof pages[number]) =>
  page.locator('.quick-rail').getByRole('button', { name: view === 'overview' ? catalog.panel.pages.overview : catalog.panel.pages[view], exact: true }).click();

test('the language picker lists every language under its own name and switches the panel, document and native app', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL, demo: false } });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const picker = page.locator('.quick-language').getByRole('combobox');
  await picker.click();
  await expect(page.getByRole('option')).toHaveText(['System language (English)', ...languages.map(language => language.name)]);
  await picker.press('Escape');
  for (const language of [...translated, languages[0]]) {
    const catalog = catalogs[language.id];
    await picker.click();
    await page.getByRole('option', { name: language.name, exact: true }).click();
    await expect(page.getByRole('heading', { name: catalog.panel.pages.settings, exact: true })).toBeVisible();
    await expect(picker).toHaveAccessibleName(catalog.common.language.heading);
    await expect(page.locator('html')).toHaveAttribute('lang', language.id);
    await expect(page.locator('html')).toHaveAttribute('dir', language.rtl ? 'rtl' : 'ltr');
    await expect(page.locator('.quick-footer .quick-update')).toHaveText(catalog.panel.footer.nextUpdate(5));
    expect((await nativeCalls(page)).filter(call => call.command === 'set_language').at(-1)?.args).toEqual({ language: language.id });
    expect(JSON.parse(await page.evaluate(key => localStorage.getItem(key) ?? '{}', SETTINGS_KEY)).language).toBe(language.id);
  }
  await picker.click();
  await page.getByRole('option', { name: '日本語' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: ja.panel.pages.overview, exact: true })).toBeVisible();
  await open(page, ja, 'settings');
  await picker.click();
  await page.getByRole('option').first().click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
});

test.describe('the system language', () => {
  test.use({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  test('is followed without a choice, with its money and number formats', async ({ page }) => {
    await demo(page);
    await expect(page.getByRole('heading', { name: ptBR.panel.pages.overview, exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.locator('.quick-cost-summary strong')).toHaveText(new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(8.42));
    await open(page, ptBR, 'settings');
    await expect(page.locator('.quick-language').getByRole('combobox')).toHaveText(ptBR.common.language.systemWith('Português (Brasil)'));
  });
});

test.describe('an unsupported system language', () => {
  test.use({ locale: 'it-IT' });
  test('falls back to English with the system region for formats', async ({ page }) => {
    await demo(page);
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.quick-cost-summary strong')).toHaveText(await page.evaluate(() => new Intl.NumberFormat('en-IT', { style: 'currency', currency: 'USD' }).format(8.42)));
  });
});

test('money follows the chosen language instead of always using the US format', async ({ page }) => {
  await demo(page, 'fr');
  const amount = new Intl.NumberFormat('fr-US', { style: 'currency', currency: 'USD' }).format(8.42);
  expect(amount).toContain('8,42');
  await expect(page.locator('.quick-cost-summary strong')).toHaveText(amount);
  await open(page, fr, 'costs');
  await expect(page.locator('.quick-cost-amount')).toContainText(',');
});

test('Arabic mirrors the panel and keeps Western digits', async ({ page }) => {
  await demo(page, 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const rail = await page.locator('.quick-rail').boundingBox();
  const body = await page.locator('.quick-body').boundingBox();
  expect(rail!.x).toBeGreaterThan(body!.x);
  await expect(page.locator('.quick-cost-summary strong')).toContainText('8.42');
  await expect(page.locator('.quick-providers')).not.toContainText(/[٠-٩]/);
});

for (const language of translated) {
  test(`${language.name}: every page is translated and fits the panel`, async ({ page }) => {
    const catalog = catalogs[language.id];
    await page.setViewportSize({ width: 360, height: 660 });
    await demo(page, language.id);
    for (const view of pages) {
      await open(page, catalog, view);
      await expect(page.locator('.quick-header h1')).toHaveText(view === 'help' ? catalog.panel.pages.about : view === 'costs' ? catalog.panel.pages.cost : catalog.panel.pages[view]);
      const overflow = await page.evaluate(() => {
        const wide = [...document.querySelectorAll<HTMLElement>('.quick-view *')].filter(element => {
          const style = getComputedStyle(element);
          return element.offsetParent !== null && style.overflowX === 'visible' && element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 0 && !!element.textContent?.trim() && !['SELECT', 'svg', 'path'].includes(element.tagName);
        });
        return { page: document.documentElement.scrollWidth > window.innerWidth, elements: wide.map(element => `${element.className || element.tagName}: ${element.textContent?.slice(0, 60)}`) };
      });
      expect(overflow.page, `${view} scrolls sideways`).toBe(false);
      expect(overflow.elements, `${view} has text wider than its box`).toEqual([]);
      // Text that escaped the catalogs shows up as English sentences.
      const english = (await page.locator('.quick-view').innerText()).split('\n').filter(line => /\b(the|your|could|with|from|this|and|not|are)\b/i.test(line));
      expect(english, `${view} shows English`).toEqual([]);
    }
  });
}

test('every language translates every native string and keeps message parameters', () => {
  for (const [id, catalog] of Object.entries(natives)) {
    for (const key of nativeStrings) expect(catalog[key]?.trim(), `${id}: ${key}`).toBeTruthy();
  }
  for (const language of translated) {
    const catalog = catalogs[language.id];
    expect(catalog.panel.costs.excludesUnpriced('1,234')).toContain('1,234');
    expect(catalog.common.reset.in('3d 4h')).toContain('3d 4h');
    expect(catalog.panel.tray.limit('Codex', 'Weekly', '42')).toMatch(/Codex[\s\S]*Weekly|Weekly[\s\S]*Codex/);
    expect(catalog.panel.help.versionLine('9.9.9', false)).toContain('9.9.9');
  }
});

test('the native string list matches the native app and the provider catalog', () => {
  execFileSync(process.execPath, ['scripts/native-strings.mjs', '--check'], { stdio: 'pipe' });
});

test('the language menu supports keyboard preview, cancellation, type-ahead and outside dismissal', async ({ page }) => {
  await nativeBridge(page, { settings: { legalVersion: LEGAL } });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const picker = page.locator('.quick-language').getByRole('combobox');
  await picker.focus();
  await picker.press('Enter');
  await picker.press('End');
  await expect(page.getByRole('listbox')).toBeInViewport();
  await picker.press('Escape');
  await expect(picker).toBeFocused();
  await expect(picker).toHaveText('System language (English)');
  await picker.press('f');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await picker.press('Enter');
  await page.locator('.quick-language h2').click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
});

test('a slow translated catalog does not delay the cold menu bar or expose an English panel', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/src/i18n/fr/index.ts*', async route => { await held; await route.continue(); });
  await nativeBridge(page, { settings: { legalVersion: LEGAL, language: 'fr', liveProviders: ['cursor'] },
    quotas: { cursor: { metrics: [{ label: 'Monthly', usedPercent: 42, resetIn: 3_600_000 }] } } });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect.poll(async () => (await nativeCalls(page)).filter(call => call.command === 'set_tray_summary').at(-1)?.args.status).toMatchObject({ provider: 'cursor', remaining: 58 });
    await expect(page.locator('.quick-view')).toBeHidden();
  } finally { release(); }
  await expect(page.locator('.quick-view')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});
