import claudeMenuBar from '../src-tauri/icons/providers/claude.png';
import codexMenuBar from '../src-tauri/icons/providers/codex.png';
import cursorMenuBar from '../src-tauri/icons/providers/cursor.png';
import openCodeMenuBar from '../src-tauri/icons/providers/opencode.png';
import { additionalLogos } from './additional/logos';

const size = 32;
const icons = new Map<string, Promise<number[] | null>>();
const menuBarLogos = new Map([
  ['claude', { source: claudeMenuBar, size: 30 }],
  ['codex', { source: codexMenuBar, size: 30 }],
  ['cursor', { source: cursorMenuBar, size: 30 }],
  // OpenCode's bundle leaves 8 transparent pixels on both vertical edges.
  ['opencode', { source: openCodeMenuBar, size: 36 }],
]);

async function renderIcon(provider: string): Promise<number[] | null> {
  const menuBarLogo = menuBarLogos.get(provider);
  const additionalLogo = additionalLogos[provider];
  const source = menuBarLogo?.source ?? additionalLogo?.src;
  if (!source) return null;

  const logo = new Image();
  logo.src = source;
  await logo.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const scale = (menuBarLogo?.size ?? 30) / Math.max(logo.naturalWidth, logo.naturalHeight);
  const width = logo.naturalWidth * scale;
  const height = logo.naturalHeight * scale;
  if (menuBarLogo) context.imageSmoothingQuality = 'high';
  context.drawImage(logo, (size - width) / 2, (size - height) / 2, width, height);
  if (menuBarLogo || additionalLogo?.monochrome) {
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size, size);
  }
  return Array.from(context.getImageData(0, 0, size, size).data);
}

export function windowsTrayIcon(provider: string): Promise<number[] | null> {
  const existing = icons.get(provider);
  if (existing) return existing;
  const pending = renderIcon(provider).catch(() => {
    icons.delete(provider);
    return null;
  });
  icons.set(provider, pending);
  return pending;
}
