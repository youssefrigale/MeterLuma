import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// Identifies the actual sources, including local changes between public releases.
function sourceId() {
  const hash = createHash('sha256');
  const files = ['index.html', 'LICENSE', 'PRIVACY.md', 'package.json', 'package-lock.json', 'src-tauri/build.rs', 'src-tauri/Cargo.toml', 'src-tauri/Info.plist', 'src-tauri/Cargo.lock', 'src-tauri/tauri.conf.json', 'vite.config.ts'];
  for (const root of ['src', 'src-tauri/src']) {
    for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (/\.(tsx?|rs|css|json|svg)$/.test(path)) files.push(join(root, path));
    }
  }
  for (const path of files.map(path => path.replaceAll('\\', '/')).sort()) hash.update(path).update('\0').update(readFileSync(path, 'utf8').replaceAll('\r\n', '\n')).update('\0');
  return hash.digest('hex').slice(0, 12);
}

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  define: { __APP_VERSION__: JSON.stringify(version), __BUILD_ID__: JSON.stringify(sourceId()) },
  // Keep the watcher out of native build output, local toolchains and agent worktrees; crawling them stalls first page loads.
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**', '**/.tools/**', '**/.claude/**', '**/artifacts/**', '**/playwright-report/**', '**/test-results/**'] } },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  // Platform floor: WebView2 (Chromium 110+) on Windows and WKWebView on macOS 13 (Safari 16).
  build: { target: ['es2022', 'chrome110', 'safari16'], cssTarget: ['chrome110', 'safari16'] },
});
