use ffmpeg_the_third as ffmpeg;
pub fn filter(layout: &str, boost: f64) -> Result<String, String> {
    if !boost.is_finite() || !(0.0..=12.0).contains(&boost) {
        return Err("Dialogue gain must be between 0 and 12 dB".into());
    }
    let surrounds: &[(&str, &str)] = match layout {
        "3.0" | "3.1" => &[],
        "5.0" | "5.1" => &[("BL", "BR")],
        "5.0(side)" | "5.1(side)" => &[("SL", "SR")],
        "7.1" => &[("BL", "BR"), ("SL", "SR")],
        _ => return Err("Choose a supported surround stream with a discrete center channel".into()),
    };
    let center = 0.5_f64.sqrt() * 10_f64.powf(boost / 20.0);
    let mut left = format!("FL+{center:.10}*FC");
    let mut right = format!("FR+{center:.10}*FC");
    for (l, r) in surrounds {
        left.push_str(&format!("+0.7071067812*{l}"));
        right.push_str(&format!("+0.7071067812*{r}"));
    }
    Ok(format!("pan=stereo|FL={left}|FR={right},alimiter=limit=0.95:level=false:latency=true"))
}

pub fn audio_layout(path: &str, index: usize) -> Result<String, String> {
    if !std::path::Path::new(path).is_file() { return Err("Open a fully downloaded local file".into()); }
    ffmpeg::init().map_err(|e| e.to_string())?;
    let input = ffmpeg::format::input(&path).map_err(|e| e.to_string())?;
    let stream = input.streams().filter(|s| s.parameters().medium() == ffmpeg::media::Type::Audio)
        .nth(index).ok_or("Audio track not found")?;
    let params = stream.parameters();
    let mut name = [0_i8; 128];
    // parameters and its layout belong to the live input, and name is writable.
    let rc = unsafe { ffmpeg::sys::av_channel_layout_describe(
        &(*params.as_ptr()).ch_layout, name.as_mut_ptr(), name.len()) };
    if rc < 0 { return Err("Audio channel layout is unknown".into()); }
    let layout = unsafe { std::ffi::CStr::from_ptr(name.as_ptr()) }.to_string_lossy().into_owned();
    Ok(layout)
}


pub fn inspect(path: &str, index: usize) -> Result<String, String> {
    let layout = audio_layout(path, index)?;
    filter(&layout, 0.0)?;
    Ok(layout)
}

/// Matches the stable player's established night-mode normalizer, with linked channels.
pub const NIGHT_FILTER: &str = "dynaudnorm=f=250:g=15:p=0.9";
pub fn processing_graph(layout: &str, boost: Option<f64>, night: bool) -> Result<String, String> {
    let limiter = "alimiter=limit=0.95:level=false:latency=true";
    let base = match boost {
        Some(gain) => filter(layout, gain)?,
        None if night => format!("aformat=channel_layouts=stereo,{limiter}"),
        None => return Err("No audio enhancement selected".into()),
    };
    Ok(if night { base.replace(limiter, &format!("{NIGHT_FILTER},{limiter}")) } else { base })
}

pub fn mix_command(ffmpeg: &std::path::Path, src: &std::path::Path, out: &std::path::Path,
    audio_index: usize, graph: &str) -> std::process::Command {
    let mut cmd = std::process::Command::new(ffmpeg);
    cmd.args(["-y", "-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:1", "-i"])
        .arg(src).args(["-map", "0:v:0", "-map", &format!("0:a:{audio_index}"), "-map", "0:s?",
            "-map_metadata", "0", "-map_chapters", "0", "-c:v", "copy", "-c:s", "copy",
            "-c:a", "aac", "-b:a", "320k", "-af", graph, "-f", "matroska"]).arg(out);
    cmd
}
