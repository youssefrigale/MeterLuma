//! User-supplied tokens. No provider profile or sign-in files are read here.
use super::ProviderId;
use base64::Engine;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
#[cfg(not(target_os = "macos"))]
use std::{io::Read, path::{Path, PathBuf}};

#[derive(Clone, Deserialize, Serialize)]
pub struct AccountToken {
    pub access_token: String,
    pub account_id: Option<String>,
}

impl AccountToken {
    pub fn parse(id: ProviderId, raw: String, account_id: Option<String>) -> Result<Self, String> {
        if matches!(id, ProviderId::Claude) { return Err("Claude subscription tokens are not supported. Use its optional local history connection.".into()); }
        let token = raw.trim().strip_prefix("Bearer ").unwrap_or(raw.trim()).trim();
        if token.is_empty() || token.len() > 16_384 || token.chars().any(char::is_whitespace) || token.chars().any(char::is_control) {
            return Err("Enter a valid account access token without spaces or line breaks.".into());
        }
        if token.starts_with("sk-") { return Err("Enter an account access token, not an API key.".into()); }
        let account_id = account_id.map(|v| v.trim().to_string()).filter(|v| !v.is_empty());
        let account_id = if matches!(id, ProviderId::Codex) {
            account_id.or_else(|| {
                let payload = token.split('.').nth(1)?;
                let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')).ok()?;
                let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
                // This is only a routing hint; the provider validates the token.
                value.pointer("/https:~1~1api.openai.com~1auth/chatgpt_account_id")?.as_str().map(str::to_string)
            }).ok_or("This Codex token needs a ChatGPT account ID. Enter the account ID with its OAuth access token.")?.into()
        } else { None };
        if account_id.as_ref().is_some_and(|id| id.len() > 256 || !id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))) {
            return Err("The ChatGPT account ID is not valid.".into());
        }
        Ok(Self { access_token: token.to_string(), account_id })
    }
    pub fn fingerprint(&self) -> [u8; 32] {
        let mut hash = Sha256::new();
        hash.update(self.access_token.len().to_be_bytes());
        hash.update(self.access_token.as_bytes());
        hash.update(self.account_id.as_deref().unwrap_or("").as_bytes());
        hash.finalize().into()
    }
}

#[derive(Deserialize, Serialize)]
struct StoredToken {
    provider: String,
    credential: AccountToken,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    generation: Option<String>,
}

fn name(id: ProviderId) -> Result<&'static str, String> {
    match id { ProviderId::Codex => Ok("codex"), ProviderId::Cursor => Ok("cursor"), ProviderId::Claude => Err("Claude subscription tokens are not supported.".into()) }
}

#[cfg(not(target_os = "macos"))]
fn path(id: ProviderId) -> Result<PathBuf, String> {
    named_path(name(id)?)
}

#[cfg(not(target_os = "macos"))]
fn named_path(name: &str) -> Result<PathBuf, String> { Ok(dirs::data_local_dir().ok_or("Secure token storage is unavailable.")?.join("app.meterluma.desktop").join("account-tokens-v1").join(format!("{name}.bin"))) }

pub(super) fn external_credential(raw: &str) -> Result<String, String> {
    let token = raw.trim().strip_prefix("Bearer ").unwrap_or(raw.trim());
    if token.is_empty() || token.len() > 16_384 || !token.is_ascii() || token.bytes().any(|byte| byte.is_ascii_whitespace() || byte.is_ascii_control()) {
        return Err("Enter a valid provider API key or access token without whitespace.".into());
    }
    Ok(token.into())
}

fn external_name(id: &str) -> Result<String, String> {
    if id.is_empty() || id.len() > 48 || !id.bytes().all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-') { return Err("Unknown additional provider".into()); }
    Ok(format!("external-{id}"))
}

pub(super) fn external_load(id: &str) -> Result<AccountToken, String> {
    let name = external_name(id)?;
    #[cfg(target_os = "macos")]
    let bytes = macos::read(&name)?;
    #[cfg(not(target_os = "macos"))]
    let bytes = read_file(&named_path(&name)?)?;
    let stored: StoredToken = serde_json::from_slice(&bytes).map_err(|_| "Saved provider credential could not be opened.")?;
    if stored.provider != name { return Err("Saved credential belongs to another provider.".into()); }
    Ok(AccountToken { access_token: external_credential(&stored.credential.access_token)?, account_id: None })
}

pub(super) fn external_save(id: &str, raw: &str, generation: Option<String>) -> Result<(), String> {
    let name = external_name(id)?;
    let bytes = serde_json::to_vec(&StoredToken { provider: name.clone(), generation, credential: AccountToken { access_token: external_credential(raw)?, account_id: None } }).map_err(|_| "Provider credential could not be secured.")?;
    #[cfg(target_os = "macos")]
    { macos::write(&name, &bytes) }
    #[cfg(not(target_os = "macos"))]
    { write_file(&named_path(&name)?, &bytes) }
}

pub(super) fn external_forget(id: &str) -> Result<(), String> {
    let name = external_name(id)?;
    #[cfg(target_os = "macos")]
    { macos::forget(&name) }
    #[cfg(not(target_os = "macos"))]
    { forget_file(&named_path(&name)?) }
}

fn saved_connection_name(connection_id: &str) -> Result<String, String> {
    match connection_id {
        "codex" | "cursor" => Ok(connection_id.into()),
        _ => {
            let id = connection_id.strip_prefix("external-").ok_or("Unknown saved connection.")?;
            let spec = super::additional::catalog::ready(id)?;
            if spec.source != "api" { return Err("This connection does not use a saved credential.".into()); }
            external_name(id)
        }
    }
}

pub(super) fn saved_generation_matches(connection_id: &str, generation: &str) -> Result<bool, String> {
    let account = saved_connection_name(connection_id)?;
    #[cfg(target_os = "macos")]
    let candidate = macos::read(&account);
    #[cfg(not(target_os = "macos"))]
    let candidate = read_file(&named_path(&account)?);
    let bytes = match candidate {
        Ok(bytes) => bytes,
        Err(message) if matches!(message.as_str(), "No saved token. Add a connection in Connections." | "No saved account token. Add one in Connections.") => return Ok(false),
        Err(message) => return Err(message),
    };
    stored_generation_matches(&bytes, &account, generation)
}

fn stored_generation_matches(bytes: &[u8], account: &str, generation: &str) -> Result<bool, String> {
    let stored: StoredToken = serde_json::from_slice(bytes).map_err(|_| "Saved token could not be opened. Replace it in Connections.")?;
    if stored.provider != account { return Err("Saved credential belongs to another provider.".into()); }
    Ok(stored.generation.as_deref() == Some(generation))
}

pub(super) fn unlock_saved_connection(connection_id: &str) -> Result<(), String> {
    let account = saved_connection_name(connection_id)?;
    #[cfg(target_os = "macos")]
    { macos::authorize(&account).map(|_| ()) }
    #[cfg(not(target_os = "macos"))]
    { let _ = account; Err("Keychain access is only available on macOS.".into()) }
}

pub fn load(id: ProviderId) -> Result<AccountToken, String> {
    #[cfg(target_os = "macos")]
    let bytes = macos::read(name(id)?)?;
    #[cfg(not(target_os = "macos"))]
    let bytes = read_file(&path(id)?)?;
    decode(id, &bytes)
}

fn decode(id: ProviderId, bytes: &[u8]) -> Result<AccountToken, String> {
    let stored: StoredToken = serde_json::from_slice(bytes).map_err(|_| "Saved token could not be opened. Replace it in Connections.".to_string())?;
    if stored.provider != name(id)? { return Err("Saved token belongs to another provider. Reconnect in Connections.".into()); }
    AccountToken::parse(id, stored.credential.access_token, stored.credential.account_id)
}

pub fn save(id: ProviderId, token: &AccountToken, generation: Option<String>) -> Result<(), String> {
    let bytes = serde_json::to_vec(&StoredToken { provider: name(id)?.into(), generation, credential: token.clone() }).map_err(|_| "Account token could not be secured.")?;
    #[cfg(target_os = "macos")]
    { macos::write(name(id)?, &bytes) }
    #[cfg(not(target_os = "macos"))]
    { write_file(&path(id)?, &bytes) }
}

pub fn forget(id: ProviderId) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    { macos::forget(name(id)?) }
    #[cfg(not(target_os = "macos"))]
    { forget_file(&path(id)?) }
}

#[cfg(not(target_os = "macos"))]
fn read_file(path: &Path) -> Result<Vec<u8>, String> {
    let mut data = Vec::new();
    std::fs::File::open(path).map_err(|error| if error.kind() == std::io::ErrorKind::NotFound { "No saved account token. Add one in Connections." } else { "Saved token could not be read." })?.take(65_537).read_to_end(&mut data).map_err(|_| "Saved token could not be read.")?;
    if data.len() > 65_536 { return Err("Saved token is invalid. Replace it in Connections.".into()); }
    unprotect(&data)
}
#[cfg(not(target_os = "macos"))]
fn write_file(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let encrypted = protect(bytes)?;
    std::fs::create_dir_all(target.parent().ok_or("Secure token storage is unavailable.")?).map_err(|_| "Secure token storage could not be created.")?;
    let temporary = target.with_extension("tmp");
    if std::fs::write(&temporary, encrypted).and_then(|_| std::fs::rename(&temporary, target)).is_err() {
        let _ = std::fs::remove_file(temporary);
        return Err("The encrypted token could not be saved.".into());
    }
    Ok(())
}
#[cfg(any(not(target_os = "macos"), test))]
fn forget_file(target: &std::path::Path) -> Result<(), String> {
    // A stale temporary file may be locked. Preserve the selected credential if cleanup fails.
    for path in [target.with_extension("tmp"), target.to_path_buf()] {
        match std::fs::remove_file(path) { Ok(()) => {}, Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}, Err(_) => return Err("The saved token could not be removed.".into()) }
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn crypt(data: &[u8], encrypt: bool) -> Result<Vec<u8>, String> {
    use std::ffi::c_void;
    #[repr(C)] struct Blob { len: u32, data: *mut u8 }
    #[link(name = "crypt32")]
    extern "system" {
        fn CryptProtectData(input: *const Blob, description: *const u16, entropy: *const Blob, reserved: *const c_void, prompt: *const c_void, flags: u32, output: *mut Blob) -> i32;
        fn CryptUnprotectData(input: *const Blob, description: *mut *mut u16, entropy: *const Blob, reserved: *const c_void, prompt: *const c_void, flags: u32, output: *mut Blob) -> i32;
    }
    #[link(name = "kernel32")] extern "system" { fn LocalFree(data: *mut c_void) -> *mut c_void; }
    let input = Blob { len: u32::try_from(data.len()).map_err(|_| "Token is too large.")?, data: data.as_ptr() as *mut u8 };
    let mut output = Blob { len: 0, data: std::ptr::null_mut() };
    // User-bound DPAPI, no machine-wide flag, and no unattended OS prompt.
    unsafe {
        let result = if encrypt { CryptProtectData(&input, std::ptr::null(), std::ptr::null(), std::ptr::null(), std::ptr::null(), 1, &mut output) }
            else { CryptUnprotectData(&input, std::ptr::null_mut(), std::ptr::null(), std::ptr::null(), std::ptr::null(), 1, &mut output) };
        if result == 0 { return Err("Windows could not secure or unlock the account token. Reconnect in Connections.".into()); }
        let bytes = std::slice::from_raw_parts(output.data, output.len as usize).to_vec();
        LocalFree(output.data.cast());
        Ok(bytes)
    }
}
#[cfg(target_os = "windows")]
const TOKEN_FILE_MAGIC: &[u8] = b"ML-DPAPI";
#[cfg(target_os = "windows")]
const TOKEN_FILE_VERSION: u8 = 1;

#[cfg(target_os = "windows")]
fn protect(data: &[u8]) -> Result<Vec<u8>, String> {
    let ciphertext = crypt(data, true)?;
    // Only ciphertext is checksummed. This detects accidental damage in the saved
    // file; user-bound DPAPI supplies the credential protection.
    let checksum = Sha256::digest(&ciphertext);
    let mut file = Vec::with_capacity(TOKEN_FILE_MAGIC.len() + 1 + checksum.len() + ciphertext.len());
    file.extend_from_slice(TOKEN_FILE_MAGIC);
    file.push(TOKEN_FILE_VERSION);
    file.extend_from_slice(&checksum);
    file.extend_from_slice(&ciphertext);
    Ok(file)
}

#[cfg(target_os = "windows")]
pub(super) fn unprotect(data: &[u8]) -> Result<Vec<u8>, String> {
    const INVALID: &str = "Saved token is invalid. Replace it in Connections.";
    let Some(envelope) = data.strip_prefix(TOKEN_FILE_MAGIC) else {
        if TOKEN_FILE_MAGIC.starts_with(data) { return Err(INVALID.into()); }
        // Older MeterLuma files and Cursor sign-ins both use raw DPAPI blobs.
        return crypt(data, false);
    };
    let (&version, payload) = envelope.split_first().ok_or(INVALID)?;
    if version != TOKEN_FILE_VERSION { return Err(INVALID.into()); }
    let (checksum, ciphertext) = payload.split_at_checked(32).ok_or(INVALID)?;
    if ciphertext.is_empty() || Sha256::digest(ciphertext)[..] != *checksum { return Err(INVALID.into()); }
    crypt(ciphertext, false)
}
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn protect(_: &[u8]) -> Result<Vec<u8>, String> { Err("Secure account tokens are supported on Windows and macOS.".into()) }
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn unprotect(_: &[u8]) -> Result<Vec<u8>, String> { Err("Secure account tokens are supported on Windows and macOS.".into()) }

#[cfg(target_os = "macos")]
mod macos;

#[cfg(test)] mod tests {
    use super::*;
    #[test] fn recovery_distinguishes_prior_and_committed_vault_records() {
        let previous = br#"{"provider":"cursor","credential":{"access_token":"fixture","account_id":null}}"#;
        let generation = "fc14256e-3286-44a1-913f-b04636852b07";
        assert!(!stored_generation_matches(previous, "cursor", generation).unwrap());
        assert!(decode(ProviderId::Cursor, previous).is_ok());
        let mut replacement: StoredToken = serde_json::from_slice(previous).unwrap();
        replacement.generation = Some(generation.to_string());
        let encoded = serde_json::to_vec(&replacement).unwrap();
        assert!(stored_generation_matches(&encoded, "cursor", generation).unwrap());
        assert!(!stored_generation_matches(&encoded, "cursor", "different").unwrap());
        assert!(stored_generation_matches(&encoded, "codex", generation).is_err());
        assert!(stored_generation_matches(b"unreadable", "cursor", generation).is_err());
    }
    #[test] fn failed_temporary_file_cleanup_preserves_the_saved_credential() {
        let root = std::env::temp_dir().join(format!("meterluma-vault-cleanup-{}-{}", std::process::id(), chrono::Utc::now().timestamp_nanos_opt().unwrap()));
        let saved = root.join("cursor.bin");
        std::fs::create_dir_all(saved.with_extension("tmp")).unwrap();
        std::fs::write(&saved, b"test ciphertext").unwrap();
        assert!(forget_file(&saved).is_err());
        assert_eq!(std::fs::read(&saved).unwrap(), b"test ciphertext");
        std::fs::remove_dir(saved.with_extension("tmp")).unwrap();
        forget_file(&saved).unwrap();
        assert!(!saved.exists());
        std::fs::remove_dir(root).unwrap();
    }
    #[test] fn saved_connection_unlock_cannot_target_provider_owned_credentials() {
        for connection in ["claude", "Claude Code-credentials", "external-../login", "external-unknown-provider"] {
            assert!(saved_connection_name(connection).is_err());
        }
        for spec in super::super::additional::catalog::catalog().unwrap().iter().filter(|spec| spec.source != "api") {
            assert!(saved_connection_name(&format!("external-{}", spec.id)).is_err());
        }
        assert_eq!(saved_connection_name("external-deepseek").unwrap(), "external-deepseek");
    }
    #[test] fn supplied_tokens_are_bounded_and_do_not_accept_api_keys_or_claude_credentials() {
        for token in ["", "bad\nheader", "bad header", "sk-api-key"] { assert!(AccountToken::parse(ProviderId::Cursor, token.into(), None).is_err()); }
        assert!(AccountToken::parse(ProviderId::Cursor, "x".repeat(16_385), None).is_err());
        assert!(AccountToken::parse(ProviderId::Claude, "not-a-real-token".into(), None).is_err());
        assert!(AccountToken::parse(ProviderId::Codex, "not-a-real-token".into(), Some("bad\r\nid".into())).is_err());
        let token = AccountToken::parse(ProviderId::Cursor, " Bearer fixture-token ".into(), None).unwrap();
        assert_eq!(token.access_token, "fixture-token");
    }
    #[test] fn codex_account_routing_is_extracted_without_trusting_it_as_authentication() {
        let payload = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(br#"{"https://api.openai.com/auth":{"chatgpt_account_id":"fixture-account"}}"#);
        let token = AccountToken::parse(ProviderId::Codex, format!("header.{payload}.signature"), None).unwrap();
        assert_eq!(token.account_id.as_deref(), Some("fixture-account"));
        let changed = AccountToken { account_id: Some("other-account".into()), ..token.clone() };
        assert_ne!(token.fingerprint(), changed.fingerprint());
        assert!(AccountToken::parse(ProviderId::Codex, "missing-claim".into(), None).is_err());
    }
    #[cfg(target_os = "windows")]
    #[test] fn protected_files_support_replacement_and_forgetting_without_cross_provider_use() {
        let root = std::env::temp_dir().join(format!("meterluma-vault-test-{}-{}", std::process::id(), chrono::Utc::now().timestamp_nanos_opt().unwrap()));
        let target = root.join("cursor.bin");
        let stored = StoredToken { provider: "cursor".into(), generation: None, credential: AccountToken { access_token: "synthetic-file-token".into(), account_id: None } };
        let bytes = serde_json::to_vec(&stored).unwrap();
        write_file(&target, &bytes).unwrap();
        let disk = std::fs::read(&target).unwrap();
        assert!(!disk.windows(stored.credential.access_token.len()).any(|w| w == stored.credential.access_token.as_bytes()));
        let unlocked = read_file(&target).unwrap();
        assert_eq!(decode(ProviderId::Cursor, &unlocked).unwrap().access_token, "synthetic-file-token");
        assert!(decode(ProviderId::Codex, &unlocked).is_err());
        let newer = StoredToken { credential: AccountToken { access_token: "synthetic-replacement-token".into(), account_id: None }, ..stored };
        write_file(&target, &serde_json::to_vec(&newer).unwrap()).unwrap();
        assert_eq!(decode(ProviderId::Cursor, &read_file(&target).unwrap()).unwrap().access_token, "synthetic-replacement-token");
        std::fs::write(target.with_extension("tmp"), disk).unwrap();
        forget_file(&target).unwrap();
        assert!(!target.exists()); assert!(!target.with_extension("tmp").exists());
        assert!(read_file(&target).is_err()); forget_file(&target).unwrap();
        std::fs::remove_dir(root).unwrap();
    }

    #[cfg(target_os = "windows")]
    #[test] fn windows_encrypts_tokens_and_rejects_damaged_ciphertext() {
        let plain = b"synthetic-test-token-only";
        let encrypted = protect(plain).unwrap();
        assert!(encrypted.starts_with(TOKEN_FILE_MAGIC));
        assert!(!encrypted.windows(plain.len()).any(|w| w == plain));
        assert_eq!(unprotect(&encrypted).unwrap(), plain);
        for index in [0, TOKEN_FILE_MAGIC.len(), TOKEN_FILE_MAGIC.len() + 1, encrypted.len() / 2] {
            let mut damaged = encrypted.clone();
            damaged[index] ^= 0xff;
            assert!(unprotect(&damaged).is_err());
        }
        for end in [0, TOKEN_FILE_MAGIC.len() - 1, TOKEN_FILE_MAGIC.len(), TOKEN_FILE_MAGIC.len() + 12, encrypted.len() - 1] {
            assert!(unprotect(&encrypted[..end]).is_err());
        }
    }

    #[cfg(target_os = "windows")]
    #[test] fn windows_reads_existing_raw_dpapi_blobs_without_rewriting_them() {
        let plain = b"synthetic-legacy-token";
        let legacy = crypt(plain, true).unwrap();
        assert_eq!(unprotect(&legacy).unwrap(), plain);
    }
}
