# SAW AI Command Center

Windows-এর জন্য local-first desktop application। Phase 1-এ desktop shell, local Hono API, dashboard, এবং workspace registration তৈরি হবে। AI model, browser automation, এবং autonomous coding এই phase-এ নেই।

## Locked decisions

| Decision | Selection |
| --- | --- |
| OS | Windows 11 |
| Desktop | Tauri 2 |
| Frontend | React + Vite + TypeScript |
| Package manager | pnpm 12.29.0 |
| Backend | Hono + Node.js |
| Desktop core | Rust |
| Database | SQLite in Phase 2; Phase 1 uses a JSON registry |
| Workspace | Managed + External |
| Runtime | Localhost only |

Frontend Next.js নয়। Tauri-এর জন্য static Vite build যথেষ্ট। Hono আলাদা local service।

## Documents

- [Phase 1 specification](docs/PHASE-1.md)
- [Implementation tasks](docs/PHASE-1-TASKS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Development](docs/DEVELOPMENT.md)
- [Security](docs/SECURITY.md)
- [Roadmap](docs/ROADMAP.md)
- [Agent rules](AGENTS.md)

## Current status

T01 (repository initialization) and T02–T09 (shared contracts, config, path safety, Hono API with auth, workspace registry and routes, and the API test suite) are implemented. `pnpm install`, `pnpm run typecheck`, `pnpm run test` (15 tests), and `pnpm run build` (desktop production build) pass.

Rust 1.100 (MSVC) and VS Build Tools are now installed, and the Tauri shell (T10–T13) is implemented: `src-tauri` spawns the API backend with a fresh per-launch token, injects it into the window as `window.__SAW_TOKEN__`, and kills the backend on exit. `pnpm --filter @saw/desktop tauri:build` produces the NSIS installer (`SAW AI Command Center_0.1.0_x64-setup.exe`, ~24 MB, bundled Node sidecar via `apps/api/scripts/prepare-sidecar.mjs`). GUI launch verification still needs a normal desktop session (the agent sandbox cannot create the WebView2 data folder under `%LOCALAPPDATA%`).

## Scripts

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm dev
```

`pnpm dev` starts the API and the Vite dashboard together (browser dev: set `SAW_PORT=4310` and `SAW_SESSION_TOKEN=dev` so the Vite proxy can forward auth). For the desktop app: `pnpm --filter @saw/desktop tauri:dev` (window + spawned backend) or `pnpm --filter @saw/desktop tauri:build` (installer; run `pnpm --filter @saw/api exec node scripts/prepare-sidecar.mjs` first to refresh the bundled sidecar).
