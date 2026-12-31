mod providers;
mod history;
mod pricing;
mod profiles;
mod exports;
mod desktop_preferences;
mod panel_shortcut;
mod notifications;
mod quick;
mod websites;
mod placement;
mod tray_status;
#[cfg(windows)]
mod windows_reading_icon;
#[cfg(windows)]
mod windows_tray_badge;
mod usage_wake;
mod i18n;

use std::time::{Duration, SystemTime};
use tauri::{
    menu::{IsMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    Manager,
};

#[tauri::command]
fn quit_app(app: tauri::AppHandle) { app.exit(0); }

fn tray_interaction(tray: &TrayIcon, event: TrayIconEvent) {
    match event {
        TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, position, .. } => quick::tray_click(tray.app_handle(), (position.x, position.y)),
        // Windows only. The second press blurs and hides the panel, so a double click ends with it open.
        TrayIconEvent::DoubleClick { button: MouseButton::Left, position, .. } => quick::open(tray.app_handle(), Some((position.x, position.y))),
        _ => {}
    }
    #[cfg(windows)]
    if matches!(event, TrayIconEvent::Click { .. } | TrayIconEvent::DoubleClick { .. }) {
        windows_tray_badge::restack();
    }
}

/// Tray menu items whose text follows the panel's language.
struct TrayMenu { show: MenuItem<tauri::Wry>, update: MenuItem<tauri::Wry>, quit: MenuItem<tauri::Wry> }

/// The panel's language, for the tray menu, update and file dialogs and notification titles.
#[tauri::command]
fn set_language(app: tauri::AppHandle, language: String) -> Result<(), String> {
    i18n::set(i18n::Language::parse(&language).ok_or("Unsupported language")?);
    let text = i18n::text();
    if let Some(menu) = app.try_state::<TrayMenu>() {
        for (item, label) in [(&menu.show, text.open), (&menu.update, text.check_updates), (&menu.quit, text.quit)] {
            item.set_text(label).map_err(|_| "The tray menu language could not be updated")?;
        }
    }
    Ok(())
}

fn tooltip(summary: &str, macos: bool) -> Result<String, &'static str> {
    let max = if macos { 1024 } else { 160 };
    if summary.chars().take(max + 1).count() > max { return Err("Tray summary is too long"); }
    let text = format!("MeterLuma · {summary}");
    // Windows reserves the last UTF-16 unit of its 128-unit buffer for the terminator.
    if macos || text.encode_utf16().count() <= 127 { return Ok(text); }
    let mut units = 0;
    let mut short: String = text.chars().take_while(|character| { units += character.len_utf16(); units <= 126 }).collect();
    short.push('…');
    Ok(short)
}

#[tauri::command]
fn set_tray_summary(app: tauri::AppHandle, summary: String, status: Option<tray_status::TrayStatus>, items: Option<Vec<tray_status::TrayStatus>>, more: Option<u8>, windows_icon: Option<Vec<u8>>) -> Result<(), String> {
    let text = tooltip(&summary, cfg!(target_os = "macos"))?;
    if let Some(status) = &status { status.title()?; }
    // The multi-provider strip is macOS-only. Windows shows the single selected percentage.
    let strip = tray_status::Strip::new(items.unwrap_or_default(), more.unwrap_or(0))?;
    let tray = app.tray_by_id("meterluma").ok_or("Tray is unavailable")?;
    #[cfg(target_os = "macos")]
    tray_status::update(&app, &tray, status.as_ref(), &strip)?;
    #[cfg(not(target_os = "macos"))]
    let _ = strip;
    #[cfg(not(windows))]
    let _ = windows_icon;
    tray.set_tooltip(Some(text))
        .map_err(|_| "The tray tooltip could not be updated")?;
    #[cfg(windows)]
    tray_status::update_windows(&app, &tray, status.as_ref(), windows_icon)?;
    Ok(())
}

const UPDATE_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);

/// The release workflow embeds `plugins.updater` only when signing keys exist. The plugin refuses to start without a
/// public key or with a non-HTTPS endpoint, so it is registered only when the embedded configuration has both.
#[cfg_attr(not(feature = "updater"), allow(dead_code))]
fn updater_configured(config: Option<&serde_json::Value>) -> bool {
    config.is_some_and(|config| config.get("pubkey").and_then(|key| key.as_str()).is_some_and(|key| !key.trim().is_empty())
        && config.get("endpoints").and_then(|endpoints| endpoints.as_array()).is_some_and(|endpoints| !endpoints.is_empty()
            && endpoints.iter().all(|endpoint| endpoint.as_str().is_some_and(|endpoint| endpoint.starts_with("https://")))))
}

/// Wall-clock time, so a computer that sleeps through the day still checks once a day.
#[cfg_attr(not(feature = "updater"), allow(dead_code))]
fn update_due(last: Option<SystemTime>, now: SystemTime) -> bool {
    last.is_none_or(|last| now.duration_since(last).map_or(true, |elapsed| elapsed >= UPDATE_INTERVAL))
}

#[cfg(feature = "updater")]
mod updates {
    use std::{sync::atomic::{AtomicBool, Ordering}, time::{Duration, SystemTime}};
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
    use tauri_plugin_updater::UpdaterExt;

    static BUSY: AtomicBool = AtomicBool::new(false);
    static ASKED: AtomicBool = AtomicBool::new(false);

    /// The plugin parses `plugins.updater` while the app starts and aborts start-up if that fails, so parse it first.
    pub fn accepts(config: Option<&serde_json::Value>) -> bool {
        config.is_some_and(|config| super::updater_configured(Some(config)) && serde_json::from_value::<tauri_plugin_updater::Config>(config.clone()).is_ok())
    }

    pub fn schedule(app: &tauri::AppHandle) {
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_secs(30));
            let mut last = None;
            loop {
                if super::update_due(last, SystemTime::now()) && check(&app, false) { last = Some(SystemTime::now()); }
                std::thread::sleep(Duration::from_secs(15 * 60));
            }
        });
    }

    /// From the tray menu. A check already running reports its result as if asked.
    pub fn check_now(app: &tauri::AppHandle) {
        ASKED.store(true, Ordering::SeqCst);
        let app = app.clone();
        std::thread::spawn(move || { check(&app, true); });
    }

    // Runs on its own thread: the dialogs block until answered and must not run on the main thread.
    fn check(app: &tauri::AppHandle, asked: bool) -> bool {
        if BUSY.swap(true, Ordering::SeqCst) { return false; }
        let result = tauri::async_runtime::block_on(async { app.updater()?.check().await });
        // A failed check is retried at the next 15-minute poll instead of waiting a day.
        let checked = result.is_ok();
        let asked = asked || ASKED.load(Ordering::SeqCst);
        match result {
            Ok(Some(update)) => {
                let text = crate::i18n::text();
                let question = crate::i18n::fill(text.update_question, &[("new", &update.version), ("current", env!("CARGO_PKG_VERSION"))]);
                let install = app.dialog().message(question).title(text.update_available).kind(MessageDialogKind::Info)
                    .buttons(MessageDialogButtons::OkCancelCustom(text.install_restart.into(), text.later.into())).blocking_show();
                if install {
                    match tauri::async_runtime::block_on(update.download_and_install(|_, _| {}, || {})) {
                        Ok(()) => app.restart(),
                        Err(error) => tell(app, MessageDialogKind::Error, text.update_failed, crate::i18n::fill(text.update_failed_body, &[("error", &error.to_string())])),
                    }
                }
            }
            Ok(None) if asked => { let text = crate::i18n::text(); tell(app, MessageDialogKind::Info, text.up_to_date, crate::i18n::fill(text.up_to_date_body, &[("version", env!("CARGO_PKG_VERSION"))])) }
            Err(error) if asked => { let text = crate::i18n::text(); tell(app, MessageDialogKind::Error, text.check_failed, crate::i18n::fill(text.check_failed_body, &[("error", &error.to_string())])) }
            Err(error) => eprintln!("Automatic update check failed: {error}"),
            Ok(None) => {}
        }
        ASKED.store(false, Ordering::SeqCst);
        BUSY.store(false, Ordering::SeqCst);
        checked
    }

    fn tell(app: &tauri::AppHandle, kind: MessageDialogKind, title: &str, message: String) {
        app.dialog().message(message).title(title).kind(kind).buttons(MessageDialogButtons::Ok).blocking_show();
    }
}

/// Release builds have no console, so a failed start explains itself instead of silently vanishing.
fn startup_failed(error: tauri::Error) -> ! {
    let message = startup_message(&error.to_string());
    eprintln!("{message}");
    #[cfg(any(target_os = "macos", windows))]
    let _ = rfd::MessageDialog::new().set_level(rfd::MessageLevel::Error).set_title("MeterLuma could not start")
        .set_description(&message).set_buttons(rfd::MessageButtons::Ok).show();
    std::process::exit(1)
}

fn startup_message(error: &str) -> String {
    format!("MeterLuma could not start: {error}\n\nOpen MeterLuma again. If it keeps failing, email support@meterluma.com with this message.")
}

pub fn run() {
    #[cfg(target_os = "macos")]
    tray_status::configure_spacing();
    let context = tauri::generate_context!();
    #[cfg(feature = "updater")]
    let updates = updates::accepts(context.config().plugins.0.get("updater"));
    #[cfg(not(feature = "updater"))]
    let updates = false;
    let builder = tauri::Builder::default()
        // First, so a second launch hands over to the running app before any other plugin starts.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| quick::open(app, None)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(|app, _, event| {
            if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed { quick::open(app, None); }
        }).build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None::<Vec<&str>>));
    #[cfg(feature = "updater")]
    let builder = if updates { builder.plugin(tauri_plugin_updater::Builder::new().build()) } else { builder };
    builder
        .manage(quick::QuickState::default())
        .manage(usage_wake::UsageWake::default())
        .manage(panel_shortcut::PanelShortcut::default())
        .manage(history::HistoryService::new())
        .invoke_handler(tauri::generate_handler![set_tray_summary, set_language, usage_wake::set_usage_wake, providers::refresh_provider, providers::connection_change::finish_connection_change, providers::connection_change::saved_connection_matches, providers::manual::connect_account_token, providers::manual::unlock_saved_connection, providers::manual::forget_account_token, providers::additional::refresh_additional_provider, providers::additional::connect_additional_provider, providers::additional::forget_additional_provider, history::read_usage_history, profiles::validate_profile, profiles::discover_local_providers, exports::save_usage_export, exports::save_support_export, exports::open_preferences_import, notifications::open_notification_settings, notifications::notification_permission, notifications::request_notification_permission, notifications::queue_usage_notification, notifications::send_test_notification, panel_shortcut::set_panel_shortcut, desktop_preferences::startup_enabled, desktop_preferences::set_startup_enabled, quick::resize_quick, quick::panel_pinned, quick::set_panel_pinned, websites::open_provider_page, quit_app])
        .setup(move |app| {
            // Created here rather than on the builder so a second instance exits before touching the provider caches.
            app.manage(providers::ProviderService::new().map_err(|error| format!("Provider networking could not be initialized: {error}"))?);
            app.manage(providers::additional::AdditionalService::new().map_err(|error| format!("Additional provider networking could not be initialized: {error}"))?);
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            notifications::present_while_active();
            if let Err(error) = desktop_preferences::initialize(app.handle()) {
                eprintln!("Could not initialize Start at login: {error}");
            }
            let version = MenuItem::with_id(app, "version", format!("MeterLuma {}", env!("CARGO_PKG_VERSION")), false, None::<&str>)?;
            let separator = PredefinedMenuItem::separator(app)?;
            let text = i18n::text();
            let show = MenuItem::with_id(app, "show", text.open, true, None::<&str>)?;
            let update = MenuItem::with_id(app, "update", text.check_updates, true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", text.quit, true, None::<&str>)?;
            app.manage(TrayMenu { show: show.clone(), update: update.clone(), quit: quit.clone() });
            let mut items: Vec<&dyn IsMenuItem<tauri::Wry>> = vec![&version, &separator, &show];
            if updates { items.push(&update); }
            items.push(&quit);
            let menu = Menu::with_items(app, &items)?;
            let icon = app.default_window_icon().ok_or("Application icon is missing")?.clone();
            TrayIconBuilder::with_id("meterluma")
                .icon(icon)
                .tooltip("MeterLuma")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => quick::open(app, None),
                    #[cfg(feature = "updater")]
                    "update" => updates::check_now(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(tray_interaction)
                .build(app)?;
            #[cfg(windows)]
            {
                tray_status::reserve_windows_reading(app, &menu);
                windows_tray_badge::start(app.handle(), &menu);
            }
            // The hidden panel can publish its first reading as soon as its webview loads.
            quick::create(app)?;
            #[cfg(target_os = "macos")]
            usage_wake::observe_system_resume(app.handle());
            #[cfg(feature = "updater")]
            if updates { updates::schedule(app.handle()); }
            Ok(())
        })
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::Focused(false) if window.label() == "quick" => quick::blurred(window),
            tauri::WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                if let Err(error) = window.hide() {
                    eprintln!("Could not hide the MeterLuma window: {error}");
                }
            }
            _ => {}
        })
        .build(context)
        .unwrap_or_else(|error| startup_failed(error))
        .run(|app, event| match event {
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => quick::open(app, None),
            tauri::RunEvent::Exit => providers::stop_background_work(),
            _ => { let _ = app; }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn tray_tooltip_is_neutral_and_fits_the_windows_limit() {
        assert_eq!(tooltip("Codex 42% left", false).unwrap(), "MeterLuma · Codex 42% left");
        let long = tooltip(&"Cursor 80% · ".repeat(12), false).unwrap();
        assert_eq!(long.encode_utf16().count(), 127);
        assert!(long.ends_with('…'));
        let wide = tooltip(&"😀".repeat(80), false).unwrap();
        assert!(wide.encode_utf16().count() <= 127 && wide.ends_with('…'));
    }
    #[test]
    fn mac_tooltip_retains_full_readings_and_warnings_within_its_own_bound() {
        let summary = "Claude Session 83% left (cached) · Codex Weekly 27% left · Claude: usage lookup failed; OpenCode Go / Go Plus: Unlock saved connection; Claude: cached usage";
        assert_eq!(tooltip(summary, true).unwrap(), format!("MeterLuma · {summary}"));
        assert!(tooltip(&"😀".repeat(1024), true).is_ok());
        assert!(tooltip(&"😀".repeat(1025), true).is_err());
        assert!(tooltip(&"x".repeat(161), false).is_err());
    }
    #[test]
    fn updater_starts_only_with_a_key_and_https_endpoints() {
        let endpoint = json!(["https://updates.example.com/{{target}}/{{arch}}/{{current_version}}"]);
        assert!(updater_configured(Some(&json!({ "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6", "endpoints": endpoint }))));
        assert!(!updater_configured(None));
        assert!(!updater_configured(Some(&json!({ "endpoints": endpoint }))));
        assert!(!updater_configured(Some(&json!({ "pubkey": "  ", "endpoints": endpoint }))));
        assert!(!updater_configured(Some(&json!({ "pubkey": "key", "endpoints": [] }))));
        assert!(!updater_configured(Some(&json!({ "pubkey": "key", "endpoints": ["http://updates.example.com/latest.json"] }))));
        assert!(!updater_configured(Some(&json!({ "pubkey": "key", "endpoints": "https://updates.example.com/latest.json" }))));
    }
    #[cfg(feature = "updater")]
    #[test]
    fn updater_plugin_is_skipped_when_its_configuration_would_abort_start_up() {
        let endpoints = json!(["https://updates.example.com/latest.json"]);
        assert!(updates::accepts(Some(&json!({ "pubkey": "key", "endpoints": endpoints }))));
        assert!(updates::accepts(Some(&json!({ "pubkey": "key", "endpoints": endpoints, "windows": { "installMode": "passive" } }))));
        assert!(!updates::accepts(Some(&json!({ "pubkey": "key", "endpoints": endpoints, "windows": { "installMode": "sideways" } }))));
        assert!(!updates::accepts(Some(&json!({ "endpoints": endpoints }))));
        assert!(!updates::accepts(None));
    }
    #[test]
    fn a_failed_start_names_the_cause_and_where_to_get_help() {
        let message = startup_message("Provider networking could not be initialized: no TLS roots");
        assert!(message.starts_with("MeterLuma could not start: Provider networking could not be initialized"));
        assert!(message.contains("support@meterluma.com"));
    }
    #[test]
    fn update_check_runs_at_start_and_then_daily() {
        let now = SystemTime::now();
        assert!(update_due(None, now));
        assert!(!update_due(Some(now), now + Duration::from_secs(60 * 60)));
        assert!(!update_due(Some(now), now + UPDATE_INTERVAL - Duration::from_secs(1)));
        assert!(update_due(Some(now), now + UPDATE_INTERVAL));
        // A clock set backwards does not postpone the next check indefinitely.
        assert!(update_due(Some(now + Duration::from_secs(3600)), now));
    }
}
