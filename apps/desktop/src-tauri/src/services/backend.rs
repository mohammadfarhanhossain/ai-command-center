use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use tauri::Manager;

use crate::state::{AppState, BackendInfo};

/// Fresh per-launch session token (never persisted, never logged).
fn generate_token() -> String {
    (0..4)
        .map(|_| uuid::Uuid::new_v4().simple().to_string())
        .collect()
}

fn workspace_root() -> PathBuf {
    let mut dir = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    for _ in 0..6 {
        if dir.join("pnpm-workspace.yaml").exists() {
            return dir;
        }
        if !dir.pop() {
            break;
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn spawn_child(token: &str, resource_dir: Option<PathBuf>) -> std::io::Result<Child> {
    let mut cmd;
    #[cfg(debug_assertions)]
    {
        // Dev: spawn the workspace API via pnpm (tsx, per T11).
        cmd = Command::new("cmd");
        cmd.args(["/C", "pnpm", "--filter", "@saw/api", "start"]);
        cmd.current_dir(workspace_root());
    }
    #[cfg(not(debug_assertions))]
    {
        // Production: bundled Node runtime + bundled API server (see
        // scripts/prepare-sidecar.mjs). Falls back to pnpm if missing.
        let res = resource_dir.unwrap_or_default();
        let node = res.join("node.exe");
        let server = res.join("server.mjs");
        if node.exists() && server.exists() {
            cmd = Command::new(node);
            cmd.arg(server);
        } else {
            eprintln!("sidecar node/server not found in resources; falling back to pnpm");
            cmd = Command::new("cmd");
            cmd.args(["/C", "pnpm", "--filter", "@saw/api", "start"]);
            cmd.current_dir(workspace_root());
        }
    }
    cmd.env("SAW_HOST", "127.0.0.1")
        .env("SAW_PORT", "0")
        .env("SAW_SESSION_TOKEN", token)
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit());
    cmd.spawn()
}

fn poll_health(port: u16, token: &str, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)) {
            let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
            let req = format!(
                "GET /api/v1/health HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer {}\r\nConnection: close\r\n\r\n",
                token
            );
            if stream.write_all(req.as_bytes()).is_ok() {
                let mut buf = [0u8; 512];
                if let Ok(n) = stream.read(&mut buf) {
                    if String::from_utf8_lossy(&buf[..n]).contains("200") {
                        return true;
                    }
                }
            }
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    false
}

/// Spawn the API, wait for SAW_PORT, poll health, then inject the token +
/// API URL into the main window as JS globals (window.__SAW_TOKEN__ etc.).
/// The token is never returned to frontend code any other way and never logged.
pub fn spawn_and_inject(app_handle: &tauri::AppHandle) {
    let token = generate_token();
    let resource_dir = app_handle.path().resource_dir().ok();
    let mut child = match spawn_child(&token, resource_dir) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("failed to spawn API backend: {}", e);
            return;
        }
    };

    let (tx, rx) = mpsc::channel::<u16>();
    if let Some(stdout) = child.stdout.take() {
        std::thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines() {
                match line {
                    Ok(l) => {
                        if let Some(rest) = l.trim().strip_prefix("SAW_PORT=") {
                            if let Ok(port) = rest.parse::<u16>() {
                                let _ = tx.send(port);
                                break;
                            }
                        }
                    }
                    Err(_) => break,
                }
            }
        });
    }

    let port = match rx.recv_timeout(Duration::from_secs(20)) {
        Ok(p) => p,
        Err(_) => {
            eprintln!("timed out waiting for API port announcement");
            let _ = child.kill();
            return;
        }
    };

    let healthy = poll_health(port, &token, Duration::from_secs(15));

    {
        let state = app_handle.state::<AppState>();
        if let Ok(mut slot) = state.backend.lock() {
            *slot = Some(BackendInfo { port, healthy });
        }
        if let Ok(mut slot) = state.child.lock() {
            *slot = Some(child);
        } else {
            return;
        }
    }

    if healthy {
        if let Some(window) = app_handle.get_webview_window("main") {
            let _ = window.eval(format!(
                "window.__SAW_TOKEN__='{}'; window.__SAW_API_URL__='http://127.0.0.1:{}';",
                token, port
            ));
        }
    }
}

pub fn kill_child(app_handle: &tauri::AppHandle) {
    let state = app_handle.state::<AppState>();
    if let Ok(mut slot) = state.child.lock() {
        if let Some(mut child) = slot.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}
