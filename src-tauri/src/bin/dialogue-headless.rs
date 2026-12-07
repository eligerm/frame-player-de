//! No Tauri app, no UI, no TV connection: runs the same inspection/filter/command builder as the app.
use frameplayer_lib::dialogue_core::{audio_layout, processing_graph, mix_command};
use std::path::PathBuf;
fn main() {
    if let Err(e) = run() { eprintln!("{e}"); std::process::exit(1); }
}
fn run() -> Result<(), String> {
    let args: Vec<String> = std::env::args().collect();
    if args.len() != 6 && args.len() != 7 { return Err("Usage: dialogue-headless FFMPEG SOURCE AUDIO_INDEX GAIN_OR_off OUTPUT [NIGHT_0_OR_1]".into()); }
    let src = PathBuf::from(&args[2]);
    let index: usize = args[3].parse::<usize>().map_err(|e| e.to_string())?;
    let gain = if args[4] == "off" { None } else { Some(args[4].parse::<f64>().map_err(|e| e.to_string())?) };
    let night = args.get(6).is_some_and(|s| s == "1");
    let out = PathBuf::from(&args[5]);
    if out.exists() || out == src { return Err("Refusing to overwrite any existing file".into()); }
    let layout = audio_layout(&args[2], index)?;
    let graph = processing_graph(&layout, gain, night)?;
    let started = std::time::Instant::now();
    let result = mix_command(&PathBuf::from(&args[1]), &src, &out, index, &graph)
        .stdout(std::process::Stdio::null()).output().map_err(|e| e.to_string())?;
    if !result.status.success() { return Err(String::from_utf8_lossy(&result.stderr).into_owned()); }
    println!("{}", serde_json::json!({"layout":layout,"gain":gain,"nightMode":night,"elapsedSeconds":started.elapsed().as_secs_f64(),"output":out}));
    Ok(())
}
