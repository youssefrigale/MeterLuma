use std::path::Path;
use tauri::Manager;
use tauri_plugin_autostart::ManagerExt;

fn initialize_default(marker: &Path, enable: impl FnOnce() -> Result<(), String>) -> Result<(), String> {
    if marker.try_exists().map_err(|_| "The saved login default could not be read.")? { return Ok(()); }
    enable()?;
    std::fs::write(marker, b"initialized\n").map_err(|_| "The login default could not be saved.".into())
}

/// Mounted downloads, translocated apps and build products can disappear independently of the installed app.
#[cfg(any(test, target_os = "macos"))]
fn transient_location(executable: &Path) -> bool {
    let path = executable.to_string_lossy();
    path.starts_with("/Volumes/") || path.contains("/AppTranslocation/")
        || path.starts_with("/private/tmp/") || path.starts_with("/tmp/")
        || path.starts_with("/private/var/folders/") || path.starts_with("/var/folders/")
        || path.contains("/bundle/macos/") || path.contains("/artifacts/local/")
        || executable.components().any(|part| part.as_os_str() == "target")
}

#[cfg(target_os = "macos")]
fn needs_login_repair(existing: &Path, running: &Path) -> bool {
    existing != running && !transient_location(running) && (transient_location(existing) || !existing.is_file())
}

#[cfg(target_os = "macos")]
fn refresh_login_location(app: &tauri::AppHandle, executable: &Path) -> Result<(), String> {
    let agent = dirs::home_dir().ok_or("The login settings folder is unavailable.")?
        .join("Library/LaunchAgents").join(format!("{}.plist", app.package_info().name));
    if !agent.try_exists().map_err(|_| "The system login setting could not be read.")? { return Ok(()); }
    let plist = plist::Value::from_file(agent).map_err(|_| "The system login setting could not be read.")?;
    let existing = plist.as_dictionary().and_then(|dict| dict.get("ProgramArguments"))
        .and_then(plist::Value::as_array).and_then(|args| args.first()).and_then(plist::Value::as_string)
        .ok_or("The system login setting could not be read.")?;
    if needs_login_repair(Path::new(existing), executable) {
        app.autolaunch().enable().map_err(|_| "Start at login could not be enabled. Check Settings.")?;
    }
    Ok(())
}

pub fn initialize(app: &tauri::AppHandle) -> Result<(), String> {
    // Development runs must not register a temporary executable to launch at login.
    if tauri::is_dev() { return Ok(()); }
    #[cfg(target_os = "macos")]
    let executable = std::env::current_exe().and_then(|path| path.canonicalize()).map_err(|_| "The app location could not be read.")?;
    #[cfg(target_os = "macos")]
    if transient_location(&executable) { return Ok(()); }
    #[cfg(target_os = "macos")]
    refresh_login_location(app, &executable)?;
    let directory = app.path().app_data_dir().map_err(|_| "The login settings folder is unavailable.")?;
    std::fs::create_dir_all(&directory).map_err(|_| "The login settings folder could not be created.")?;
    initialize_default(&directory.join("startup-default-v1"), || {
        let startup = app.autolaunch();
        if !startup.is_enabled().map_err(|_| "The system login setting could not be read.")? {
            startup.enable().map_err(|_| "Start at login could not be enabled. Check Settings.")?;
        }
        if !startup.is_enabled().map_err(|_| "The system login setting could not be verified.")? {
            return Err("The system did not confirm Start at login. Check Settings.".into());
        }
        Ok(())
    })
}

#[tauri::command]
pub async fn startup_enabled(app: tauri::AppHandle) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || app.autolaunch().is_enabled().map_err(|_| "The system login setting could not be read.".into()))
        .await.map_err(|_| "The system login setting could not be checked.".to_string())?
}

#[tauri::command]
pub async fn set_startup_enabled(app: tauri::AppHandle, enabled: bool) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let startup = app.autolaunch();
        #[cfg(target_os = "macos")]
        if enabled && (tauri::is_dev() || transient_location(&std::env::current_exe().map_err(|_| "The app location could not be read.")?)) {
            return Err("Open the installed app before enabling Start at login.".into());
        }
        if enabled { startup.enable() } else { startup.disable() }.map_err(|_| "The system login setting could not be changed. Check your system permissions.".to_string())?;
        startup.is_enabled().map_err(|_| "The changed login setting could not be verified.".to_string())
    }).await.map_err(|_| "The system login setting could not be changed.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn login_default_is_applied_once_and_later_system_opt_out_is_preserved() {
        let directory = std::env::temp_dir().join(format!("meterluma-startup-{}-once", std::process::id()));
        std::fs::create_dir_all(&directory).unwrap();
        let marker = directory.join("startup-default-v1");
        let enabled = std::cell::Cell::new(false);
        initialize_default(&marker, || { enabled.set(true); Ok(()) }).unwrap();
        assert!(enabled.get());
        assert!(marker.is_file());
        enabled.set(false);
        initialize_default(&marker, || { enabled.set(true); Ok(()) }).unwrap();
        assert!(!enabled.get(), "A later OS or app opt-out must survive restarting.");
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn copies_on_a_disk_image_or_in_quarantine_are_not_registered_for_login() {
        assert!(transient_location(Path::new("/Volumes/MeterLuma/MeterLuma.app/Contents/MacOS/meterluma")));
        assert!(transient_location(Path::new("/private/var/folders/xy/T/AppTranslocation/1A2B/d/MeterLuma.app/Contents/MacOS/meterluma")));
        assert!(!transient_location(Path::new("/Applications/MeterLuma.app/Contents/MacOS/meterluma")));
        assert!(!transient_location(Path::new("/Users/someone/Applications/MeterLuma.app/Contents/MacOS/meterluma")));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn login_repair_preserves_existing_copies_and_ignores_checkout_launches() {
        let installed = Path::new("/Applications/MeterLuma.app/Contents/MacOS/meterluma");
        let built = Path::new("/Users/test/dev/target/release/bundle/macos/MeterLuma.app/Contents/MacOS/meterluma");
        assert!(!needs_login_repair(installed, built));
        assert!(needs_login_repair(built, installed));
        let existing = std::env::current_dir().unwrap().join("Cargo.toml");
        assert!(existing.is_file());
        assert!(!needs_login_repair(&existing, installed));
        assert!(needs_login_repair(Path::new("/missing/moved/MeterLuma"), installed));
    }

    #[test]
    fn failed_login_registration_remains_retryable() {
        let directory = std::env::temp_dir().join(format!("meterluma-startup-{}-retry", std::process::id()));
        std::fs::create_dir_all(&directory).unwrap();
        let marker = directory.join("startup-default-v1");
        assert!(initialize_default(&marker, || Err("permission denied".into())).is_err());
        assert!(!marker.exists());
        initialize_default(&marker, || Ok(())).unwrap();
        assert!(marker.is_file());
        std::fs::remove_dir_all(directory).unwrap();
    }
}
