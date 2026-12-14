# Development

## Prerequisites on this machine

Checked on 14 December 2026:

| Tool | Result |
| --- | --- |
| Node.js | 24.21.0 |
| pnpm | 12.29.0 at `%APPDATA%\npm\pnpm.cmd` |
| Git | 2.54.0 |
| rustc / cargo | Not on `PATH` |
| Visual Studio Build Tools | Not verified |
| WebView2 | Not verified |

Install Rust before the Tauri tasks:

```powershell
winget install Rustlang.Rustup
rustup default stable-msvc
rustup update
rustc --version
cargo --version
```

Install the Visual Studio Build Tools workload **Desktop development with C++**, including the Windows SDK. WebView2 is required to render the Tauri window. Current Windows 11 installs usually include it.

## Commands

From this folder:

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm dev
```

`pnpm dev` runs `@saw/api` and `@saw/desktop` in parallel. For browser dev, pin a fixed API port + dev token so the Vite proxy can forward auth without baking a token into the bundle:

```powershell
$env:SAW_PORT = "4310"
$env:SAW_SESSION_TOKEN = "dev-token"
pnpm dev
```

Copy `.env.example` to `.env` only when a test needs a fixed port or token. Do not commit `.env`. `SAW_ALLOW_EMPTY_TOKEN=1` is for tests only and is rejected when `NODE_ENV=production`.

## Layout

Application source goes in `apps/` and `packages/`. Specifications stay in `docs/`. Agent instructions stay in `AGENTS.md`.

## Tauri init

After Rust and MSVC are available, from `apps/desktop`:

```powershell
pnpm add @tauri-apps/api
pnpm add -D @tauri-apps/cli
pnpm exec tauri init
```

Point the dev URL at the Vite server and the frontend dist at `dist`. Then continue with task T10 in `docs/PHASE-1-TASKS.md`.

## Verification before calling Phase 1 done

Run the twelve checks in `docs/PHASE-1.md`. A passing `pnpm test` covers the API checks. The desktop launch, automatic backend start, shutdown, and Windows installer need the Tauri shell.
