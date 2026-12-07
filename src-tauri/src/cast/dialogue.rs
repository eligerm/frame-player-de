//! Surround-only dialogue demo. Separate cache variants; source is read-only.
use std::path::PathBuf;
use std::sync::Arc;
use super::{CastService, prepare};
use crate::dialogue_core::{inspect, audio_layout, processing_graph, mix_command};
#[cfg(test)]
use crate::dialogue_core::filter;

#[tauri::command]
pub async fn dialogue_inspect(path: String, audio_index: usize) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || inspect(&path, audio_index)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn dialogue_prepare(app: tauri::AppHandle, service: tauri::State<'_, Arc<CastService>>,
    path: String, audio_index: usize, boost: f64, enhance_center: Option<bool>, night_mode: Option<bool>, hevc_tag: bool, duration: f64, cap_bytes: u64,
) -> Result<String, String> {
    let job = super::PreparationLease::acquire(service.inner())?;
    let service = service.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let _job = job;
        let center = enhance_center.unwrap_or(true);
        let night = night_mode.unwrap_or(false);
        let layout = audio_layout(&path, audio_index)?;
        let graph = processing_graph(&layout, center.then_some(boost), night)?;
        let src = PathBuf::from(path);
        let meta = src.metadata().map_err(|e| e.to_string())?;
        let base = prepare::prepare_key(&src, &meta, audio_index as i64, true);
        // Exact gain bits and layout distinguish every mix; never share with passthrough.
        let key = format!("audio-v2-{base}-{:016x}-{hevc_tag}-{center}-{night}", boost.to_bits());
        let dir = crate::portable::cache_dir(&app)?.join("cast");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let out = dir.join(format!("{key}.mkv"));
        if out.metadata().map(|m| m.len() > 0).unwrap_or(false) { return Ok(out.to_string_lossy().into_owned()); }
        let tmp = dir.join(format!("{key}.part"));
        let ffmpeg = prepare::ffmpeg_bin(&app).ok_or("Demo FFmpeg is missing")?;
        let cmd = mix_command(&ffmpeg, &src, &tmp, audio_index, &graph);
        if let Err(e) = prepare::run_ffmpeg_job(&app, &service, cmd, duration) {
            let _ = std::fs::remove_file(&tmp); return Err(e);
        }
        std::fs::rename(&tmp, &out).map_err(|e| e.to_string())?;
        prepare::prune_for_service(&service, &dir, &out, cap_bytes);
        Ok(out.to_string_lossy().into_owned())
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dialogue_rejects_stereo_quad_unknown_and_invalid_gain() {
        for layout in ["stereo", "quad", "unknown", "7.1(wide)"] { assert!(filter(layout, 6.0).is_err()); }
        assert!(filter("5.1", f64::NAN).is_err());
        assert!(filter("5.1", 13.0).is_err());
    }
    #[test]
    fn dialogue_keeps_front_coefficients_and_boosts_center_only() {
        let base = filter("5.1", 0.0).unwrap();
        let boosted = filter("5.1", 6.0).unwrap();
        assert!(base.contains("FL=FL+0.7071067812*FC+0.7071067812*BL"));
        assert!(boosted.contains("FL=FL+1.4108635132*FC+0.7071067812*BL"));
        assert!(boosted.ends_with("alimiter=limit=0.95:level=false:latency=true"));
    }
}

#[cfg(test)]
mod night_tests {
    use crate::dialogue_core::{processing_graph, NIGHT_FILTER};
    #[test]
    fn night_mode_works_with_stereo_without_a_center_channel() {
        let graph = processing_graph("stereo", None, true).unwrap();
        assert!(graph.starts_with("aformat=channel_layouts=stereo,"));
        assert!(graph.contains(NIGHT_FILTER));
        assert!(!graph.contains("FC"));
        assert!(processing_graph("stereo", Some(6.0), true).is_err());
    }
    #[test]
    fn combined_night_mode_keeps_peak_protection_last() {
        let graph = processing_graph("5.1", Some(6.0), true).unwrap();
        assert!(graph.contains("1.4108635132*FC"));
        assert!(graph.ends_with("dynaudnorm=f=250:g=15:p=0.9,alimiter=limit=0.95:level=false:latency=true"));
    }
}
