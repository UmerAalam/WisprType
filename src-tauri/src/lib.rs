use base64::Engine;
use enigo::Keyboard;
use tauri::{Emitter, Manager};

#[cfg(windows)]
mod focus;
#[cfg(windows)]
mod hotkey;

include!(concat!(env!("OUT_DIR"), "/migrations.rs"));

fn sql_migrations() -> Vec<tauri_plugin_sql::Migration> {
    migrations()
        .into_iter()
        .map(|(version, description, sql)| tauri_plugin_sql::Migration {
            version,
            description,
            sql,
            kind: tauri_plugin_sql::MigrationKind::Up,
        })
        .collect()
}

/// The hub is a second window of the same binary. In development it is its own
/// Vite server; a release build has the hub dist staged under the pill's, which
/// is what keeps `frontendDist` a single directory.
fn hub_url() -> tauri::WebviewUrl {
    if cfg!(debug_assertions) {
        tauri::WebviewUrl::External("http://localhost:3001/hub/".parse().expect("hub dev url"))
    } else {
        tauri::WebviewUrl::App("hub/index.html".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:wispr.db", sql_migrations())
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            show_bar,
            hide_bar,
            insert_text,
            log_note,
            open_hub,
            save_recording,
            load_recording,
            delete_recording
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

            // Alt+W is a global shortcut: it works even when the bar is hidden
            // and another application has focus. The Rust side only forwards
            // the keypress; the webview owns the recording and transcription
            // state machine so the UI can finish before the window closes.
            app.global_shortcut()
                .on_shortcut("Alt+W", |app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        let _ = app.emit("wispr-toggle", ());
                    }
                })?;

            // Alt+H has to be handled here rather than emitted: the hub window is
            // meant to open even while the pill is hidden and listening to nothing.
            app.global_shortcut()
                .on_shortcut("Alt+H", |app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        if let Err(error) = raise_hub(app) {
                            log::error!("[wispr] hub did not open: {error}");
                        }
                    }
                })?;

            // Alt+W can only toggle. Hold-to-talk needs the release too, which
            // the global-shortcut plugin never reports on Windows.
            #[cfg(windows)]
            hotkey::spawn(app.handle().clone());

            // A development run opens the hub on its own: the pill window starts
            // hidden, so without this there would be nothing on screen to look at.
            // The wait is for Vite on 3001, which turbo starts in parallel.
            #[cfg(debug_assertions)]
            {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    for _ in 0..60 {
                        if std::net::TcpStream::connect("127.0.0.1:3001").is_ok() {
                            break;
                        }
                        std::thread::sleep(std::time::Duration::from_millis(500));
                    }
                    if let Err(error) = raise_hub(&handle) {
                        log::error!("[wispr] hub did not open: {error}");
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building WisprType");
}

/// Either window can raise the pill, so the target is named rather than taken
/// from the calling window.
fn bar(app: &tauri::AppHandle) -> Result<tauri::WebviewWindow, String> {
    app.get_webview_window("main")
        .ok_or_else(|| "the pill window is gone".to_string())
}

#[tauri::command]
fn show_bar(app: tauri::AppHandle, focus: Option<bool>) -> Result<(), String> {
    let window = bar(&app)?;
    let take_focus = focus.unwrap_or(true);

    #[cfg(windows)]
    if take_focus {
        if let Ok(own) = window.hwnd() {
            focus::capture(own.0 as isize);
        }
    }

    let _ = window.show();
    if take_focus {
        let _ = window.set_focus();
    }
    Ok(())
}

#[tauri::command]
fn hide_bar(app: tauri::AppHandle) -> Result<(), String> {
    bar(&app)?.hide().map_err(|error| error.to_string())
}

/// The overlay window is hidden while the models warm up, so the webview's own
/// numbers only reach a terminal by coming through here.
#[tauri::command]
fn log_note(note: String) {
    log::info!("[wispr] {note}");
}

/// Shows the hub, building it the first time. A closed hub is destroyed by the
/// window manager, so this is also how it comes back.
fn raise_hub(app: &tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("hub") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        return Ok(());
    }

    let window = tauri::WebviewWindowBuilder::new(app, "hub", hub_url())
        .title("Wispr Hub")
        .inner_size(1180.0, 760.0)
        .min_inner_size(900.0, 560.0)
        .center()
        .resizable(true)
        .visible(true)
        .build()
        .map_err(|error| error.to_string())?;

    // A window created by a process another one launched inherits that parent's
    // start-minimized preference, which is why this is repeated after the build
    // rather than left to `visible(true)`.
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
    Ok(())
}

#[tauri::command]
fn open_hub(app: tauri::AppHandle) -> Result<(), String> {
    raise_hub(&app)
}

fn recordings_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("recordings");
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

/// Recording names come from the webview, so they are reduced to what a file
/// name may be. `..` in one would otherwise write outside the data directory.
fn safe_name(name: &str) -> String {
    name.chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
        .collect::<String>()
        .trim_start_matches('.')
        .to_string()
}

#[tauri::command]
fn save_recording(app: tauri::AppHandle, name: String, data: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|error| error.to_string())?;
    let file = recordings_dir(&app)?.join(safe_name(&name));
    std::fs::write(file, bytes).map_err(|error| error.to_string())
}

#[tauri::command]
fn load_recording(app: tauri::AppHandle, name: String) -> Result<Option<String>, String> {
    let file = recordings_dir(&app)?.join(safe_name(&name));
    match std::fs::read(file) {
        Ok(bytes) => Ok(Some(
            base64::engine::general_purpose::STANDARD.encode(bytes),
        )),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
fn delete_recording(app: tauri::AppHandle, name: String) -> Result<(), String> {
    let file = recordings_dir(&app)?.join(safe_name(&name));
    match std::fs::remove_file(file) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

/// Types the finished transcript into whichever field had focus before the bar
/// opened. Hiding the window is what frees the caret, but it does not say where
/// the caret goes, so the saved window is reactivated first.
#[tauri::command]
fn insert_text(text: String, window: tauri::Window) -> Result<(), String> {
    #[cfg(windows)]
    focus::release();

    let _ = window.hide();

    tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(std::time::Duration::from_millis(180));

        let settings = enigo::Settings::default();
        let mut enigo = enigo::Enigo::new(&settings).map_err(|error| error.to_string())?;
        enigo.text(&text).map_err(|error| error.to_string())?;

        Ok::<(), String>(())
    });

    Ok(())
}
