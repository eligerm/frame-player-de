//! DE retained full-movie TV mixes. Markers survive launches and override LRU/session eviction.
use std::{collections::BTreeSet, path::{Path, PathBuf}};
use super::prepare::prepare_key;

pub(super) fn safe_file(dir: &Path, target: &Path) -> bool {
    if dir.is_symlink() || !target.is_file() || target.is_symlink() { return false; }
    match (dir.canonicalize(), target.canonicalize()) {
        (Ok(d), Ok(t)) => t.parent() == Some(d.as_path()) && matches!(t.extension().and_then(|x| x.to_str()), Some("mkv" | "mp4")),
        _ => false,
    }
}
pub(super) fn retained(dir: &Path, target: &Path) -> bool {
    let markers = dir.join(".de-retain");
    if markers.is_symlink() { return false; }
    target.file_name().is_some_and(|name| {
        let p = markers.join(name);
        !p.is_symlink() && p.is_file()
    })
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
                if safe_file(dir, &p) && keys.iter().any(|k| name == format!("{k}.mp4") || name.starts_with(&format!("audio-v2-{k}-")) || name.starts_with(&format!("tracks-v2-{k}-"))) {
                    found.insert(p.to_string_lossy().into_owned());
                    if name.starts_with("tracks-v2-") {
                        if let Some(legacy_name) = name.rsplit('-').next() {
                            let legacy = dir.join(legacy_name);
                            if safe_file(dir, &legacy) { found.insert(legacy.to_string_lossy().into_owned()); }
                        }
                    }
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
    match std::fs::create_dir(&markers) {
        Ok(()) => {},
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {},
        Err(e) => return Err(e.to_string()),
    }
    if markers.is_symlink() || !markers.is_dir() || markers.canonicalize().map_err(|e| e.to_string())?.parent() != Some(dir.canonicalize().map_err(|e| e.to_string())?.as_path()) {
        return Err("invalid retention marker directory".into());
    }
    // On macOS anchor marker creation to an opened, non-symlink directory.
    // Never truncate existing paths, even if a marker is malformed or swapped.
    #[cfg(target_os = "macos")]
    let marker_dir = {
        use std::os::unix::fs::OpenOptionsExt;
        std::fs::OpenOptions::new().read(true).custom_flags(libc::O_DIRECTORY | libc::O_NOFOLLOW).open(&markers).map_err(|e| e.to_string())?
    };
    for p in paths {
        let name = Path::new(p).file_name().unwrap();
        #[cfg(target_os = "macos")]
        {
            use std::os::{fd::{AsRawFd, FromRawFd}, unix::ffi::OsStrExt};
            let name = std::ffi::CString::new(name.as_bytes()).map_err(|e| e.to_string())?;
            // SAFETY: directory fd and NUL-terminated basename live through openat.
            let fd = unsafe { libc::openat(marker_dir.as_raw_fd(), name.as_ptr(), libc::O_WRONLY | libc::O_CREAT | libc::O_EXCL | libc::O_NOFOLLOW | libc::O_CLOEXEC, 0o600) };
            if fd >= 0 {
                // Empty presence markers need no writes, and cannot damage existing content.
                drop(unsafe { std::fs::File::from_raw_fd(fd) });
            } else {
                let e = std::io::Error::last_os_error();
                if e.kind() != std::io::ErrorKind::AlreadyExists { return Err(e.to_string()); }
                let mut stat = std::mem::MaybeUninit::<libc::stat>::uninit();
                let ok = unsafe { libc::fstatat(marker_dir.as_raw_fd(), name.as_ptr(), stat.as_mut_ptr(), libc::AT_SYMLINK_NOFOLLOW) };
                if ok != 0 || unsafe { stat.assume_init() }.st_mode & libc::S_IFMT != libc::S_IFREG {
                    return Err("invalid retention marker".into());
                }
            }
        }
        #[cfg(not(target_os = "macos"))]
        {
            let marker = markers.join(name);
            match std::fs::OpenOptions::new().write(true).create_new(true).open(&marker) {
                Ok(_) => {},
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists && !marker.is_symlink() && marker.is_file() => {},
                Err(e) => return Err(e.to_string()),
            }
        }
    }
    Ok(())
}
#[tauri::command]
pub fn de_retain_variants(app: tauri::AppHandle, paths: Vec<String>) -> Result<(), String> {
    retain(&crate::portable::cache_dir(&app)?.join("cast"), &paths)
}
fn remove_marker(dir: &Path, path: &Path) {
    let markers = dir.join(".de-retain");
    #[cfg(target_os = "macos")]
    {
        use std::os::{fd::AsRawFd, unix::{ffi::OsStrExt, fs::OpenOptionsExt}};
        let Ok(fd) = std::fs::OpenOptions::new().read(true).custom_flags(libc::O_DIRECTORY | libc::O_NOFOLLOW).open(&markers) else { return; };
        let Some(name) = path.file_name().and_then(|n| std::ffi::CString::new(n.as_bytes()).ok()) else { return; };
        unsafe { libc::unlinkat(fd.as_raw_fd(), name.as_ptr(), 0); }
    }
    #[cfg(not(target_os = "macos"))]
    if !markers.is_symlink() { if let Some(name) = path.file_name() { let _ = std::fs::remove_file(markers.join(name)); } }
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
        remove_marker(&dir, &path);
        freed += size;
    }
    Ok(freed)
}
#[cfg(test)]
mod tests {

    #[cfg(unix)]
    #[test]
    fn deleting_a_marker_never_follows_a_symlinked_marker_directory() {
        let root = std::env::temp_dir().join(format!("de-remove-marker-{}", std::process::id()));
        let dir = root.join("cast"); let outside = root.join("outside");
        std::fs::create_dir_all(&dir).unwrap(); std::fs::create_dir_all(&outside).unwrap();
        let file = outside.join("mix.mkv"); std::fs::write(&file, b"metadata fixture").unwrap();
        std::os::unix::fs::symlink(&outside, dir.join(".de-retain")).unwrap();
        remove_marker(&dir, &dir.join("mix.mkv"));
        assert!(file.exists()); std::fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn retain_refuses_symlink_markers_and_never_truncates_existing_files() {
        let root = std::env::temp_dir().join(format!("de-marker-file-{}", std::process::id()));
        let dir = root.join("cast"); std::fs::create_dir_all(dir.join(".de-retain")).unwrap();
        let mix = dir.join("mix.mkv"); std::fs::write(&mix, b"metadata fixture").unwrap();
        let outside = root.join("outside.bin"); std::fs::write(&outside, b"untouched").unwrap();
        let marker = dir.join(".de-retain/mix.mkv"); std::os::unix::fs::symlink(&outside, &marker).unwrap();
        assert!(retain(&dir, &[mix.to_string_lossy().into_owned()]).is_err());
        assert_eq!(std::fs::read(&outside).unwrap(), b"untouched");
        std::fs::remove_file(&marker).unwrap(); std::fs::write(&marker, b"old marker contents").unwrap();
        retain(&dir, &[mix.to_string_lossy().into_owned()]).unwrap();
        assert_eq!(std::fs::read(&marker).unwrap(), b"old marker contents");
        std::fs::remove_dir_all(root).unwrap();
    }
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
    #[test]
    #[cfg(unix)]
    fn de_regression_symlinked_retain_directory() {
        let base=std::env::temp_dir().join(format!("de-audit-retain-{}",std::process::id()));
        let dir=base.join("cast");let outside=base.join("outside");
        std::fs::create_dir_all(&dir).unwrap();std::fs::create_dir_all(&outside).unwrap();
        let mix=dir.join("mix.mkv");std::fs::write(&mix,b"metadata fixture only").unwrap();
        let victim=outside.join("mix.mkv");std::fs::write(&victim,b"outside metadata fixture").unwrap();
        std::os::unix::fs::symlink(&outside,dir.join(".de-retain")).unwrap();
        assert!(retain(&dir,&[mix.to_string_lossy().into_owned()]).is_err());
        assert_eq!(std::fs::read(&victim).unwrap(),b"outside metadata fixture");
        std::fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn de_regression_track_copy_discovery() {
        let base=std::env::temp_dir().join(format!("de-audit-tracks-{}",std::process::id()));
        let dir=base.join("cast");std::fs::create_dir_all(&dir).unwrap();
        let src=base.join("source.bin");std::fs::write(&src,b"metadata fixture only").unwrap();
        let track=super::super::prepare::TrackSource{file:None,index:0,lang:None,title:None,transcode:true,channels:2};
        let key=super::super::prepare::tracks_key(&src,&src.metadata().unwrap(),&[track],&[],false);
        let mix=dir.join(format!("{key}.mp4"));std::fs::write(&mix,b"metadata fixture only").unwrap();
        assert_eq!(variants(&dir,&src,&[]).len(),1);
        assert_eq!(variants(&dir,&src,&[mix.to_string_lossy().into_owned()]).len(),1);
        let legacy = dir.join(format!("{}.mp4", key.rsplit('-').next().unwrap()));
        std::fs::hard_link(&mix, &legacy).unwrap();
        assert_eq!(variants(&dir, &src, &[]).len(), 2, "both legacy and source-prefixed names belong to the movie");
        std::fs::remove_dir_all(base).unwrap();
    }

}

/// Only full-movie files in the managed cast directory, for an explicitly listed idle-quit cleanup.
#[tauri::command]
pub fn de_cached_variants(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let dir = crate::portable::cache_dir(&app)?.join("cast");
    Ok(std::fs::read_dir(&dir).map(|entries| entries.flatten().map(|e| e.path())
        .filter(|p| safe_file(&dir, p)).map(|p| p.to_string_lossy().into_owned()).collect()).unwrap_or_default())
}
