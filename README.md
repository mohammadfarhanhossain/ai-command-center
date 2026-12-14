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

Rust is not installed on this machine yet, so the Tauri shell (T10–T15) is not initialized. Install the prerequisites in `docs/DEVELOPMENT.md`, then continue from task T10 in `docs/PHASE-1-TASKS.md`.

## Scripts

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm dev
```

`pnpm dev` starts the API and the Vite dashboard together. The desktop window starts only after Tauri is initialized.
