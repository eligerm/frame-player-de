//! DE quit negotiation. A close request must not tear down mpv before the decision.
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager};
#[derive(Default)]
pub struct QuitGate { pub ready: AtomicBool, pub allowed: AtomicBool }
#[tauri::command]
pub fn de_cleanup_ready(gate: tauri::State<'_, QuitGate>) { gate.ready.store(true, Ordering::SeqCst); }
#[tauri::command]
pub fn de_finish_quit(app: tauri::AppHandle, gate: tauri::State<'_, QuitGate>) {
    gate.allowed.store(true, Ordering::SeqCst);
    app.exit(0);
}
pub fn negotiate(app: &tauri::AppHandle) -> bool {
    let gate = app.state::<QuitGate>();
    if gate.ready.load(Ordering::SeqCst) && !gate.allowed.load(Ordering::SeqCst) {
        let _ = app.emit("de://request-quit", ());
        true
    } else { false }
}

// The Dock's Quit command asks NSApplication's delegate directly; it need not
// pass through a Tauri menu event. Add the documented delegate callback where
// Tao leaves it absent, so it negotiates the same decision as Cmd+Q/window close.
#[cfg(target_os = "macos")]
mod macos {
    use objc2::{rc::Retained, runtime::{AnyClass, AnyObject, Imp, Sel}, sel, MainThreadMarker};
    use objc2_app_kit::NSApplication;
    use std::sync::OnceLock;
    static APP: OnceLock<tauri::AppHandle> = OnceLock::new();
    #[link(name = "objc")]
    unsafe extern "C" {
        fn class_addMethod(class: *mut AnyClass, name: Sel, implementation: Imp, types: *const std::ffi::c_char) -> bool;
    }
    unsafe extern "C-unwind" fn should_terminate(_: *mut AnyObject, _: Sel, _: *mut AnyObject) -> usize {
        if APP.get().is_some_and(super::negotiate) { 0 } else { 1 }
    }
    pub fn install(app: &tauri::AppHandle) {
        let Some(mtm) = MainThreadMarker::new() else { return; };
        let Some(delegate) = NSApplication::sharedApplication(mtm).delegate() else { return; };
        let _ = APP.set(app.clone());
        let object = Retained::as_ptr(&delegate).cast::<AnyObject>();
        // SAFETY: the retained delegate is alive on the main thread. The
        // selector has AppKit's NSUInteger(id, SEL, NSApplication*) signature.
        // Only add a missing method; never replace Tao's implementation.
        unsafe {
            let class = (&*object).class();
            let selector = sel!(applicationShouldTerminate:);
            if class.instance_method(selector).is_none() {
                let imp: Imp = std::mem::transmute(should_terminate as unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize);
                if !class_addMethod(class as *const AnyClass as *mut AnyClass, selector, imp, c"Q@:@".as_ptr()) {
                    eprintln!("DE could not install the macOS termination decision hook");
                }
            }
        }
    }
}
#[cfg(target_os = "macos")]
pub use macos::install as install_termination_gate;
