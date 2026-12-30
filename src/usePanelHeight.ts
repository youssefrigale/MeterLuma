import { useEffect, type RefObject } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { m } from './i18n';

function verticalInsets(style: CSSStyleDeclaration) {
  return parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
}

// Settings is taller than most displays, so it keeps a fixed height and scrolls inside (owner decision,
// reaffirmed 2026-11-08) instead of filling the screen. Every other page asks for its natural height; the
// native side clamps each request to the display work area. Content height never depends on the viewport
// height, so a resize cannot feed back into the next measurement.
const SETTINGS_PANEL_HEIGHT = 850;

function preferredHeight(panel: HTMLElement) {
  if (panel.querySelector('.quick-settings')) return SETTINGS_PANEL_HEIGHT;
  const scroll = panel.querySelector<HTMLElement>('.quick-scroll')!;
  const content = panel.querySelector<HTMLElement>('.quick-content')!;
  const footer = panel.querySelector<HTMLElement>('.quick-footer')!;
  const top = panel.querySelector<HTMLElement>('.panel-top')!;
  const bodyHeight = content.getBoundingClientRect().height + verticalInsets(getComputedStyle(scroll)) + footer.getBoundingClientRect().height;
  return Math.ceil(Math.min(4096, Math.max(300, top.getBoundingClientRect().height + bodyHeight) + verticalInsets(getComputedStyle(panel))));
}

export function usePanelHeight(panel: RefObject<HTMLElement | null>, onError: (message: string) => void) {
  useEffect(() => {
    if (!isTauri()) return;
    if (!document.documentElement.classList.contains('native-macos')) {
      void invoke('resize_quick').catch(() => onError(m.settings.panelResizeFailed));
      return;
    }
    const root = panel.current!;
    let active = true;
    let frame = 0;
    let requested = 0;
    let pending = Promise.resolve();
    const measure = () => {
      frame = 0;
      const height = preferredHeight(root);
      if (height === requested) return;
      requested = height;
      // Serialize native resizes so a slower old request cannot restore a previous page's height.
      pending = pending.then(async () => { if (active && height === requested) await invoke('resize_quick', { height }); })
        .catch(() => { if (active) onError(m.settings.panelResizeFailed); });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const sizes = new ResizeObserver(schedule);
    for (const selector of ['.quick-content', '.quick-footer', '.panel-top']) sizes.observe(root.querySelector(selector)!);
    window.addEventListener('focus', schedule);
    measure();
    return () => { active = false; cancelAnimationFrame(frame); sizes.disconnect(); window.removeEventListener('focus', schedule); };
  }, [panel, onError]);
}
