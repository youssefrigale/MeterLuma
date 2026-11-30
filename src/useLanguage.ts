import { useEffect, useLayoutEffect, useReducer, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { applyLanguage, loadLanguage, resolveLanguage, type LanguageSetting, type Language } from './i18n';

export function useLanguage(setting: LanguageSetting = 'system') {
  const [, redraw] = useReducer((value: number) => value + 1, 0);
  const resolved = resolveLanguage(setting);
  const [failure, setFailure] = useState<Language>();
  const loaded = applyLanguage(setting);
  const fallback = !loaded && failure === resolved.id;
  if (fallback) applyLanguage('en');
  useLayoutEffect(() => {
    if (loaded || fallback) {
      document.documentElement.classList.remove('loading-initial-language');
      return;
    }
    let current = true;
    void loadLanguage(resolved.id).then(() => { if (current) redraw(); }).catch(() => { if (current) setFailure(resolved.id); });
    return () => { current = false; };
  }, [resolved.id, loaded, fallback]);
  useEffect(() => {
    window.addEventListener('languagechange', redraw);
    return () => window.removeEventListener('languagechange', redraw);
  }, []);
  useEffect(() => { if ((loaded || fallback) && isTauri()) void invoke('set_language', { language: fallback ? 'en' : resolved.id }).catch(() => {}); }, [loaded, fallback, resolved.id]);
  useEffect(() => { if (failure && resolved.id !== failure) setFailure(undefined); }, [failure, resolved.id]);
  return loaded || fallback;
}
