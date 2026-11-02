// Readie for macOS and Windows: one window showing the same reader as the web app, bundled inside the
// app (works offline; documents and notes stay on this computer). Web links are fetched through the
// reader's own link fetcher (see VITE_LINK_FETCHER in the release workflow).

// No console window behind the app on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{webview::DownloadEvent, Manager, WebviewUrl, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        // Native folder picker (for choosing where notes are saved) and writing files into that folder.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let handle = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Readie")
                .inner_size(1280.0, 840.0)
                .min_inner_size(720.0, 520.0)
                // Let the reader handle dropped files itself (Tauri would otherwise take the drop and the
                // page would never see the file).
                .disable_drag_drop_handler()
                // Downloads (notes as PDF or Word, the marked-up document) go to the Downloads folder.
                .on_download(move |_webview, event| {
                    if let DownloadEvent::Requested { destination, .. } = event {
                        if let Ok(dir) = handle.path().download_dir() {
                            if let Some(name) = destination.file_name().map(|n| n.to_owned()) {
                                *destination = dir.join(name);
                            }
                        }
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Readie could not start");
}
