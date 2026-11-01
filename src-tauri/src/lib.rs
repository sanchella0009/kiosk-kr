use tauri::{AppHandle, Manager};
use tauri_plugin_updater::UpdaterExt;

#[tauri::command]
fn exit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![exit_app])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // Secure kiosk: block context menu and DevTools hotkeys, enable clean exit
            if let Some(window) = app.get_webview_window("main") {
                let app_handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { .. } = event {
                        app_handle.exit(0);
                    }
                });

                let _ = window.eval(
                    r#"
                    window.addEventListener('contextmenu', function(e) { e.preventDefault(); }, false);
                    window.addEventListener('keydown', function(e) {
                        // Emergency hotkey: Ctrl + Alt + Q
                        if (e.ctrlKey && e.altKey && (e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й')) {
                            if (window.__TAURI__ && window.__TAURI__.process) {
                                window.__TAURI__.process.exit(0);
                            } else {
                                window.close();
                            }
                            return;
                        }

                        // Block devtools, refresh and fullscreen toggles
                        if (
                            e.key === 'F5' ||
                            e.key === 'F11' ||
                            e.key === 'F12' ||
                            (e.ctrlKey && (e.key === 'r' || e.key === 'R' || e.key === 'u' || e.key === 'U')) ||
                            (e.ctrlKey && e.shiftKey && (e.key === 'i' || e.key === 'I' || e.key === 'j' || e.key === 'J' || e.key === 'c' || e.key === 'C'))
                        ) {
                            e.preventDefault();
                        }
                    }, false);
                    "#,
                );
            }

            // Background OTA update worker
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                // Wait 15 seconds after boot before checking updates
                tokio::time::sleep(std::time::Duration::from_secs(15)).await;
                check_ota_update(&handle).await;

                // Recheck every 2 hours
                let mut interval = tokio::time::interval(std::time::Duration::from_secs(7200));
                loop {
                    interval.tick().await;
                    check_ota_update(&handle).await;
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

async fn check_ota_update(handle: &AppHandle) {
    match handle.updater() {
        Ok(updater) => match updater.check().await {
            Ok(Some(update)) => {
                log::info!("OTA update available: version {}", update.version);
                if let Err(e) = update
                    .download_and_install(
                        |chunk_len, total| {
                            log::info!("Downloaded chunk {chunk_len} of {:?}", total);
                        },
                        || {
                            log::info!("OTA download completed successfully.");
                        },
                    )
                    .await
                {
                    log::warn!("OTA download/install error: {e}");
                } else {
                    log::info!("OTA update installed! Restarting application...");
                    handle.restart();
                }
            }
            Ok(None) => {
                log::info!("App is up-to-date.");
            }
            Err(e) => {
                log::info!("OTA update check failed (likely offline): {e}");
            }
        },
        Err(e) => {
            log::warn!("Failed to initialize updater: {e}");
        }
    }
}
