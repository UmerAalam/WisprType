//! Remembers which window had the caret before the pill took focus, so the
//! transcript is typed back into it instead of into whatever Windows activates
//! once the overlay is hidden.

use std::sync::Mutex;

use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, IsWindow, SetForegroundWindow};

/// `HWND` wraps a raw pointer, which makes it `!Send`, so the address is stored.
static TARGET: Mutex<Option<isize>> = Mutex::new(None);

/// Call this only when the pill is about to take focus, or it records itself.
/// An address rather than an `HWND`: Tauri and this crate resolve different
/// `windows` versions, and their handle types do not interchange.
pub fn capture(own: isize) {
    let address = unsafe { GetForegroundWindow() }.0 as isize;
    if address == 0 || address == own {
        return;
    }

    let mut stored = TARGET
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    *stored = Some(address);
}

/// Hands the caret back once, before the overlay is hidden. The pill owns the
/// foreground here, which is one of the states Windows allows
/// `SetForegroundWindow` from; hiding first would forfeit that.
pub fn release() {
    let target = TARGET
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .take();

    let Some(value) = target else { return };
    let hwnd = HWND(value as *mut core::ffi::c_void);
    if unsafe { IsWindow(Some(hwnd)) }.as_bool() {
        unsafe {
            let _ = SetForegroundWindow(hwnd);
        }
    }
}
