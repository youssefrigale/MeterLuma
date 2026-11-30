# Development

Build MeterLuma from source for development or testing.

Install **Node.js 22.22 or newer**, **stable Rust**, and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your operating system. Desktop builds require the Xcode command-line tools on macOS, or the MSVC C++ build tools and Windows SDK on Windows. The macOS deployment target is 13.0 or newer.

```sh
git clone https://github.com/youssefrigale/MeterLuma.git
cd MeterLuma
npm ci
npm run desktop:dev
```

The desktop app starts in the menu bar or system tray. Click its icon and open **Connections** to choose a provider. If Codex limits are unavailable, check that the official Codex CLI is installed and signed in. If a local profile is not detected, select its supported folder under **Multiple local accounts**.

For a browser-only development preview:

```sh
npm run dev
```

Open `http://127.0.0.1:1420`. Browser previews cannot read native provider connections; sample data is available only in development.

### Build and check

```sh
npm run build
cargo test --manifest-path src-tauri/Cargo.toml --lib
npx playwright install chromium webkit
npm test
npm run test:webkit
npm run test:release
```

After `npm run build` on macOS, run the native hidden-window probe from the checkout.

```sh
swift scripts/mac-hidden-webview.swift dist
swift scripts/mac-hidden-webview.swift dist --default-policy
swift scripts/mac-hidden-webview.swift dist --without-wakes
```

The probe loads the production renderer in two hidden, nonpersistent WKWebViews. Its Swift fixture implements the native wake bridge and supplies a synthetic Codex response after 15 seconds. The completion wake lets one view show 58% live and the other show 78% cached. The cached view must request its reset deadline and clear the percentage when that deadline arrives. Both views then receive a process-local workspace wake notification. The probe checks that the renderer and its AppKit window stay hidden throughout.

The first command uses the app’s scheduling policy on macOS 14 or later. The second uses WebKit’s default policy, matching the configuration available on macOS 13. Running it on a newer system exercises that configuration on the installed WebKit version. The third disables the native wakes as a negative control. On systems that suspend hidden IPC or timers, this run times out with a nonzero exit status. The process-local notification exercises the resume path without sleeping the Mac.

Build the desktop application for the current operating system:

```sh
npm run desktop:build
```

Windows builds are unsigned. The public Mac app is ad-hoc signed. Developer ID signing and notarization are deferred. See the [release process](release-process.md) for packaging and updater configuration.

### Languages

The panel ships in English, French, Arabic, Spanish, Japanese, Brazilian Portuguese and German.

- **Interface text** lives in `src/i18n/en/*.ts` (the source) and `src/i18n/<language>/*.ts`. Components read `m.<namespace>.<key>` from `src/i18n`; `m` follows the chosen language, so read it while rendering and never copy it into a module-level constant. Each language implements the English catalog's exact type, so `npm run build` fails on a missing, extra or misspelled message. Messages with numbers take a `number` and use `num()` and `plural()` from `src/i18n/runtime.ts`.
- **Native and catalog text** (usage-window labels, provider errors and descriptions) arrives in English and is shown through `nativeText()`. After changing such text in `src-tauri/src` or `src/additional/catalog.json`, run `node scripts/native-strings.mjs` and translate the new entries in every `src/i18n/<language>/native.ts`; the i18n test fails while the list is stale.
- **Native menus and dialogs** (tray menu, update and save dialogs, notification text) are in `src-tauri/src/i18n.rs`, switched by the `set_language` command.
- **Formats**: use `money()`, `count()`, `formatTime()` and the other helpers in `src/format.ts`, or `activeLocale()`, never a fixed locale. Machine-readable exports and the support diagnostics stay English.
- **Right to left**: Arabic sets `dir="rtl"`. Use logical CSS properties (`margin-inline-start`, `text-align: end`, `inset-inline-start`) instead of left/right.
