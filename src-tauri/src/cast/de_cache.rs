//! DE retained full-movie TV mixes. Markers survive launches and override LRU/session eviction.
use std::{collections::BTreeSet, path::{Path, PathBuf}};
use super::prepare::prepare_key;

fn safe_file(dir: &Path, target: &Path) -> bool {
    if !target.is_file() || target.is_symlink() { return false; }
    match (dir.canonicalize(), target.canonicalize()) {
        (Ok(d), Ok(t)) => t.parent() == Some(d.as_path()) && matches!(t.extension().and_then(|x| x.to_str()), Some("mkv" | "mp4")),
        _ => false,
    }
}
pub(super) fn retained(dir: &Path, target: &Path) -> bool {
    target.file_name().is_some_and(|name| dir.join(".de-retain").join(name).is_file())
}
fn variants(dir: &Path, source: &Path, known: &[String]) -> Vec<String> {
    let mut found = BTreeSet::new();
    for name in known {
        let p = Path::new(name);
        if safe_file(dir, p) { found.insert(p.to_string_lossy().into_owned()); }
    }
    if let Ok(meta) = source.metadata() {
        let keys: Vec<String> = (-1..128).flat_map(|i| [prepare_key(source, &meta, i, true), prepare_key(source, &meta, i, false)]).collect();
        if let Ok(entries) = std::fs::read_dir(dir) {
            for e in entries.flatten() {
                let p = e.path();
                let name = e.file_name().to_string_lossy().into_owned();
                if safe_file(dir, &p) && keys.iter().any(|k| name == format!("{k}.mp4") || name.starts_with(&format!("audio-v2-{k}-"))) {
                    found.insert(p.to_string_lossy().into_owned());
                }
            }
        }
    }
    found.into_iter().collect()
}
#[tauri::command]
pub fn de_media_variants(app: tauri::AppHandle, source: String, known: Vec<String>) -> Result<Vec<String>, String> {
    Ok(variants(&crate::portable::cache_dir(&app)?.join("cast"), Path::new(&source), &known))
}
fn retain(dir: &Path, paths: &[String]) -> Result<(), String> {
    for p in paths { if !safe_file(dir, Path::new(p)) { return Err("not a cached TV mix".into()); } }
    let markers = dir.join(".de-retain");
    std::fs::create_dir_all(&markers).map_err(|e| e.to_string())?;
    for p in paths {
        std::fs::write(markers.join(Path::new(p).file_name().unwrap()), b"Retained by the viewer\n").map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[tauri::command]
pub fn de_retain_variants(app: tauri::AppHandle, paths: Vec<String>) -> Result<(), String> {
    retain(&crate::portable::cache_dir(&app)?.join("cast"), &paths)
}
#[tauri::command]
pub fn de_delete_variants(app: tauri::AppHandle, paths: Vec<String>) -> Result<u64, String> {
    let dir = crate::portable::cache_dir(&app)?.join("cast");
    // Validate the entire request before deleting anything; never follow symlinks.
    for p in &paths { if !safe_file(&dir, Path::new(p)) { return Err("not a cached TV mix".into()); } }
    let mut freed = 0;
    for p in paths {
        let path = PathBuf::from(p);
        let size = path.metadata().map_err(|e| e.to_string())?.len();
        std::fs::remove_file(&path).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(dir.join(".de-retain").join(path.file_name().unwrap()));
        freed += size;
    }
    Ok(freed)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn retention_rejects_outside_files_and_discovers_all_audio_variants() {
        let root = std::env::temp_dir().join(format!("de-retention-{}", std::process::id()));
        let dir = root.join("cast"); std::fs::create_dir_all(&dir).unwrap();
        let source = root.join("source.mkv"); std::fs::write(&source, b"metadata-only unit fixture").unwrap();
        let key = prepare_key(&source, &source.metadata().unwrap(), 0, true);
        let a = dir.join(format!("audio-v2-{key}-gainA.mkv"));
        let b = dir.join(format!("audio-v2-{key}-gainB.mkv"));
        std::fs::write(&a, b"fixture").unwrap(); std::fs::write(&b, b"fixture").unwrap();
        assert_eq!(variants(&dir, &source, &[]).len(), 2);
        assert!(retain(&dir, &[source.to_string_lossy().into_owned()]).is_err());
        retain(&dir, &[a.to_string_lossy().into_owned()]).unwrap();
        assert!(retained(&dir, &a)); assert!(!retained(&dir, &b));
        let current = dir.join("current.mp4"); std::fs::write(&current, b"current").unwrap();
        super::super::prepare::prune_cast_cache(&dir, &current, 0);
        assert!(a.exists(), "Retain must override eviction even with a zero cache cap");
        assert!(!b.exists(), "Unretained variants still follow the cache cap");
        #[cfg(unix)] {
            let link = dir.join("escape.mkv"); std::os::unix::fs::symlink(&source, &link).unwrap();
            assert!(!safe_file(&dir, &link));
        }
        std::fs::remove_dir_all(root).unwrap();
    }
}

/// Only full-movie files in the managed cast directory, for an explicitly listed idle-quit cleanup.
#[tauri::command]
pub fn de_cached_variants(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let dir = crate::portable::cache_dir(&app)?.join("cast");
    Ok(std::fs::read_dir(&dir).map(|entries| entries.flatten().map(|e| e.path())
        .filter(|p| safe_file(&dir, p)).map(|p| p.to_string_lossy().into_owned()).collect()).unwrap_or_default())
}
