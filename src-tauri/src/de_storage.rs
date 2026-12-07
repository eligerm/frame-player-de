//! Read-only storage accounting. Never follows symlinks or scans arbitrary parent directories.
use std::{collections::HashSet, path::{Path, PathBuf}};
use tauri::Manager;
#[derive(serde::Serialize, Default)]
pub struct StorageSummary { app: u64, movies: u64, mixes: u64, other: u64, external: u64, total: u64, folder: String }
#[cfg(unix)]
fn identity(p: &Path, m: &std::fs::Metadata) -> String { use std::os::unix::fs::MetadataExt; let _ = p; format!("{}:{}", m.dev(), m.ino()) }
#[cfg(not(unix))]
fn identity(p: &Path, _: &std::fs::Metadata) -> String { p.to_string_lossy().to_lowercase() }
fn size(p: &Path, seen: &mut HashSet<String>) -> u64 {
    let Ok(meta) = p.symlink_metadata() else { return 0; };
    if meta.file_type().is_symlink() { return 0; }
    if meta.is_file() { return if seen.insert(identity(p, &meta)) { meta.len() } else { 0 }; }
    std::fs::read_dir(p).map(|r| r.flatten().map(|e| size(&e.path(), seen)).sum()).unwrap_or(0)
}
#[tauri::command]
pub async fn de_storage_summary(app: tauri::AppHandle, service: tauri::State<'_, std::sync::Arc<crate::torrent::TorrentService>>, external: Vec<String>) -> Result<StorageSummary, String> {
    let service = service.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let cache = crate::portable::cache_dir(&app)?;
        let mut seen = HashSet::new();
        let mut out = StorageSummary { folder: cache.to_string_lossy().into_owned(), ..Default::default() };
        out.movies = size(&cache.join("torrents"), &mut seen);
        for folder in crate::torrent::de_storage_folders(&app, &service)? { out.movies += size(&folder, &mut seen); }
        out.mixes = size(&cache.join("cast"), &mut seen);
        out.other = size(&cache, &mut seen);
        for dir in [crate::portable::data_dir(&app).ok(), crate::portable::config_dir(&app).ok(), app.path().app_local_data_dir().ok()] .into_iter().flatten() { out.other += size(&dir, &mut seen); }
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        #[cfg(target_os = "macos")]
        let bundle = exe.parent().and_then(Path::parent).and_then(Path::parent).map(Path::to_path_buf).unwrap_or(exe);
        #[cfg(not(target_os = "macos"))]
        let bundle = exe;
        out.app = size(&bundle, &mut seen);
        for file in external.into_iter().take(300) {
            let p = PathBuf::from(file);
            if p.is_absolute() && p.is_file() { out.external += size(&p, &mut seen); }
        }
        out.total = out.app + out.movies + out.mixes + out.other + out.external;
        Ok(out)
    }).await.map_err(|e| e.to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accounting_deduplicates_and_skips_symlinks() {
        let p = std::env::temp_dir().join(format!("de-storage-{}", std::process::id()));
        std::fs::create_dir_all(&p).unwrap();
        std::fs::write(p.join("data"), b"12345").unwrap();
        #[cfg(unix)] std::os::unix::fs::symlink(p.join("data"), p.join("link")).unwrap();
        let mut seen = HashSet::new(); assert_eq!(size(&p, &mut seen), 5); assert_eq!(size(&p, &mut seen), 0);
        std::fs::remove_dir_all(p).unwrap();
    }
}

/// Resolve legacy compatibility aliases before matching a movie to its managed torrent folder.
#[tauri::command]
pub fn de_canonical_media_path(path: String) -> Result<String, String> {
    let p = Path::new(&path);
    if !p.is_absolute() || !p.is_file() { return Err("not a local movie file".into()); }
    Ok(crate::short_form(&p.canonicalize().map_err(|e| e.to_string())?))
}

/// Cache identity for local subtitle selection. Replacements at the same path must re-match.
#[tauri::command]
pub fn de_media_fingerprint(path: String) -> Result<String, String> {
    let p = Path::new(&path);
    if !p.is_absolute() || !p.is_file() { return Err("not a local media file".into()); }
    let m = p.metadata().map_err(|e| e.to_string())?;
    let modified = m.modified().map_err(|e| e.to_string())?.duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos();
    Ok(format!("{}:{}:{}", identity(p, &m), m.len(), modified))
}
