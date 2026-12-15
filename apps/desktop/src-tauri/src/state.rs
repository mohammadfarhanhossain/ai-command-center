use std::process::Child;
use std::sync::Mutex;

#[derive(Clone, serde::Serialize)]
pub struct BackendInfo {
    pub port: u16,
    pub healthy: bool,
}

#[derive(Default)]
pub struct AppState {
    pub backend: Mutex<Option<BackendInfo>>,
    pub child: Mutex<Option<Child>>,
}
