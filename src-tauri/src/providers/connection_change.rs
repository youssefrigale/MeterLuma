//! The renderer owns connection preferences and the native process owns credentials.
//! Keep the provider lock until the renderer has durably selected this change.
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicU32, Ordering},
        LazyLock, Mutex,
    },
    time::Duration,
};
use tauri::ipc::{Channel, JavaScriptChannelId};
use tokio::sync::oneshot;

pub(super) type Ready = Option<Channel<serde_json::Value>>;
type Replies = HashMap<u32, oneshot::Sender<bool>>;
static REPLIES: LazyLock<Mutex<Replies>> = LazyLock::new(Mutex::default);
static NEXT: AtomicU32 = AtomicU32::new(1);
const CANCELLED: &str = "connection_settings_unavailable";

pub(super) fn channel(ready: Option<JavaScriptChannelId>, webview: tauri::Webview) -> Ready {
    ready.map(|ready| ready.channel_on(webview))
}

pub(super) async fn confirm(ready: Ready, snapshot: impl serde::Serialize) -> Result<(), String> {
    let Some(ready) = ready else { return Ok(()) };
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let (reply, response) = oneshot::channel();
    REPLIES.lock().map_err(|_| CANCELLED)?.insert(id, reply);
    let saved = ready
        .send(serde_json::json!({ "id": id, "snapshot": snapshot }))
        .is_ok()
        && matches!(
            tokio::time::timeout(Duration::from_secs(30), response).await,
            Ok(Ok(true))
        );
    REPLIES.lock().map_err(|_| CANCELLED)?.remove(&id);
    if saved {
        Ok(())
    } else {
        Err(CANCELLED.into())
    }
}

#[tauri::command]
pub fn finish_connection_change(id: u32, saved: bool) -> Result<(), String> {
    REPLIES
        .lock()
        .map_err(|_| CANCELLED)?
        .remove(&id)
        .ok_or(CANCELLED)?
        .send(saved)
        .map_err(|_| CANCELLED.into())
}

pub(super) fn validate_generation(value: Option<&str>) -> Result<(), String> {
    if value.is_none_or(|id| {
        id.len() == 36
            && id
                .bytes()
                .all(|byte| byte.is_ascii_hexdigit() || byte == b'-')
    }) {
        Ok(())
    } else {
        Err(CANCELLED.into())
    }
}

#[tauri::command]
pub async fn saved_connection_matches(
    core: tauri::State<'_, super::ProviderService>,
    additional: tauri::State<'_, super::additional::AdditionalService>,
    connection_id: String,
    generation: String,
) -> Result<bool, String> {
    validate_generation(Some(&generation))?;
    let gate = if let Some(id) = connection_id.strip_prefix("external-") {
        super::additional::catalog::ready(id)?;
        additional.gate(id)
    } else {
        match connection_id.as_str() {
            "codex" => core.connection_gate("token:codex"),
            "cursor" => core.connection_gate("token:cursor"),
            _ => return Err("Unknown saved connection.".into()),
        }
    };
    let _turn = gate.lock().await;
    tauri::async_runtime::spawn_blocking(move || {
        super::tokens::saved_generation_matches(&connection_id, &generation)
    })
    .await
    .map_err(|_| "The saved account token could not be read.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::ipc::InvokeResponseBody;

    #[test]
    fn vault_change_requires_positive_settings_acknowledgement() {
        for saved in [false, true] {
            let channel = Channel::new(move |body| {
                let InvokeResponseBody::Json(json) = body else {
                    panic!("Expected JSON")
                };
                let question: serde_json::Value = serde_json::from_str(&json).unwrap();
                let id = serde_json::from_value(question["id"].clone()).unwrap();
                finish_connection_change(id, saved).unwrap();
                assert!(finish_connection_change(id, true).is_err());
                Ok(())
            });
            assert_eq!(
                tauri::async_runtime::block_on(confirm(Some(channel), ())).is_ok(),
                saved
            );
        }
    }
}
