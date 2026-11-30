//! A hidden WKWebView may defer a completed IPC fetch or JavaScript timer. Give it
//! one execution turn after lookups and at the next renderer-requested deadline.
#[cfg(target_os = "macos")]
use std::{sync::Mutex, time::Duration};
use tauri::WebviewWindow;
#[cfg(target_os = "macos")]
use tauri::{async_runtime::JoinHandle, Manager};

#[derive(Default)]
pub struct UsageWake {
    #[cfg(target_os = "macos")]
    deadline: Mutex<DeadlineTask>,
    #[cfg(target_os = "macos")]
    completion: Mutex<Option<JoinHandle<()>>>,
}

#[cfg(target_os = "macos")]
fn wake(window: &WebviewWindow) {
    let _ = window.eval("window.dispatchEvent(new Event('meterluma-usage-wake'))");
}

#[cfg(target_os = "macos")]
pub fn after_lookup(window: &WebviewWindow) {
    if window.label() != "quick" {
        return;
    }
    let state = window.state::<UsageWake>();
    let mut completion = state
        .completion
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    if let Some(previous) = completion.take() {
        previous.abort();
    }
    let panel = window.clone();
    // Let Tauri deliver the command response first. One trailing wake serves concurrent returns.
    *completion = Some(tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(100)).await;
        wake(&panel);
    }));
}

#[cfg(not(target_os = "macos"))]
pub fn after_lookup(_: &WebviewWindow) {}

// Provider polls, Retry-After deadlines and cached windows are all shorter than a calendar month.
const MAX_DELAY_MS: i64 = 32 * 24 * 60 * 60 * 1000;
fn valid_deadline(deadline: i64, now: i64) -> bool {
    deadline > 0 && deadline <= now.saturating_add(MAX_DELAY_MS)
}

#[cfg(target_os = "macos")]
type DeadlineTask = Option<(i64, JoinHandle<()>)>;

#[cfg(target_os = "macos")]
fn replace_timer(window: &WebviewWindow, current: &mut DeadlineTask, deadline: Option<i64>) {
    if let Some((_, previous)) = current.take() {
        previous.abort();
    }
    let Some(time) = deadline else { return };
    let panel = window.clone();
    let task = tauri::async_runtime::spawn(async move {
        loop {
            let wait = time.saturating_sub(chrono::Utc::now().timestamp_millis());
            if wait <= 0 {
                break;
            }
            tokio::time::sleep(Duration::from_millis(wait.min(MAX_DELAY_MS) as u64)).await;
        }
        let state = panel.state::<UsageWake>();
        let mut armed = state.deadline.lock().unwrap_or_else(|err| err.into_inner());
        if armed.as_ref().is_some_and(|(when, _)| *when == time) {
            armed.take();
            drop(armed);
            wake(&panel);
        }
    });
    *current = Some((time, task));
}

#[cfg(target_os = "macos")]
fn register_resume(
    center: &objc2_foundation::NSNotificationCenter,
    callback: impl Fn() + Send + Sync + 'static,
) {
    use block2::RcBlock;
    use objc2_foundation::NSNotification;
    let block = RcBlock::new(move |_: std::ptr::NonNull<NSNotification>| callback());
    // The center owns its block observer until it is removed or the center is destroyed.
    // Register once for the workspace center's lifetime, on the notification's posting thread.
    unsafe {
        center.addObserverForName_object_queue_usingBlock(
            Some(objc2_app_kit::NSWorkspaceDidWakeNotification),
            None,
            None,
            &block,
        );
    }
}

#[cfg(target_os = "macos")]
pub fn observe_system_resume(app: &tauri::AppHandle) {
    let app = app.clone();
    let center = objc2_app_kit::NSWorkspace::sharedWorkspace().notificationCenter();
    register_resume(&center, move || {
        let Some(panel) = app.get_webview_window("quick") else {
            return;
        };
        let state = panel.state::<UsageWake>();
        let mut current = state.deadline.lock().unwrap_or_else(|err| err.into_inner());
        // Darwin's monotonic clock can pause during sleep. Re-arm a still-future wall-clock
        // deadline even if the next renderer calculation returns the same timestamp.
        let now = chrono::Utc::now().timestamp_millis();
        let future = current
            .as_ref()
            .map(|(when, _)| *when)
            .filter(|when| *when > now);
        replace_timer(&panel, &mut current, future);
        drop(current);
        wake(&panel);
    });
}

#[tauri::command]
pub fn set_usage_wake(window: WebviewWindow, deadline: Option<i64>) -> Result<(), &'static str> {
    if window.label() != "quick"
        || deadline
            .is_some_and(|value| !valid_deadline(value, chrono::Utc::now().timestamp_millis()))
    {
        return Err("Invalid usage wake request.");
    }
    #[cfg(target_os = "macos")]
    {
        let state = window.state::<UsageWake>();
        let mut current = state.deadline.lock().unwrap_or_else(|err| err.into_inner());
        if current.as_ref().map(|(time, _)| *time) != deadline {
            replace_timer(&window, &mut current, deadline);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_os = "macos")]
    #[test]
    fn process_local_workspace_notification_reaches_resume_handler_once() {
        use std::sync::{
            atomic::{AtomicUsize, Ordering},
            Arc,
        };
        let center = objc2_foundation::NSNotificationCenter::new();
        let received = Arc::new(AtomicUsize::new(0));
        let signal = received.clone();
        register_resume(&center, move || {
            signal.fetch_add(1, Ordering::SeqCst);
        });
        unsafe {
            center.postNotificationName_object(objc2_app_kit::NSWorkspaceDidWakeNotification, None);
        }
        assert_eq!(received.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn accepts_already_due_or_monthly_deadlines_and_rejects_invalid_times() {
        let now = 1_800_000_000_000;
        assert!(valid_deadline(now - 1, now));
        assert!(valid_deadline(now + MAX_DELAY_MS, now));
        assert!(!valid_deadline(0, now));
        assert!(!valid_deadline(i64::MAX, now));
    }
}
