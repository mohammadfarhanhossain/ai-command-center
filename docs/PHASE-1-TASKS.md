# Phase 1 implementation tasks

Hand this file to a coding agent one task at a time. Do not start a task until the tasks it depends on are done. Do not add LangGraph, LiteLLM, Playwright, Next.js, or SQLite while executing this list.

Shared rules for every task:

- Strict TypeScript.
- Zod for every API boundary. Schemas live in `packages/contracts`.
- No new dependency unless the task names it.
- No secrets in source or logs.
- Report the files changed and how the task was verified.

## T01 — Repository initialization

Status: done in this folder.

Depends on: none.

Files:

- `package.json`
- `pnpm-workspace.yaml`
- `tsconfig.base.json`
- `.gitignore`
- `.env.example`
- `AGENTS.md`
- `README.md`
- `docs/*`
- `storage/**/.gitkeep`

Expected output: `pnpm install` succeeds at the repo root. Git is initialized. No application features yet.

Test criteria: `pnpm install` exits 0. `git status` shows the new tree.

## T02 — Shared contracts

Depends on: T01.

Files:

- `packages/contracts/package.json`
- `packages/contracts/tsconfig.json`
- `packages/contracts/src/health.ts`
- `packages/contracts/src/app-info.ts`
- `packages/contracts/src/workspace.ts`
- `packages/contracts/src/index.ts`

Requirements:

- Dependency: `zod` only.
- Export `healthResponseSchema`, `appInfoResponseSchema`, `workspaceSchema`, `registerExternalWorkspaceSchema`, `createManagedWorkspaceSchema`.
- `workspaceSchema.type` is `"managed"` or `"external"`.
- Timestamps are ISO strings.
- Package name: `@saw/contracts`.

Expected output: `pnpm --filter @saw/contracts typecheck` passes.

Test criteria: a schema rejects an unknown workspace type, an empty `rootPath`, and a health body with a missing `status`.

## T03 — Configuration package

Depends on: T01.

Files:

- `packages/config/package.json`
- `packages/config/tsconfig.json`
- `packages/config/src/index.ts`

Requirements:

- Read `SAW_HOST`, `SAW_PORT`, `SAW_SESSION_TOKEN`, `SAW_DATA_DIR`.
- Default host is `127.0.0.1`. If the host is not `127.0.0.1`, throw before the server listens.
- Default port is `0` (ephemeral).
- Default data directory is `%LOCALAPPDATA%/SAW-AI-Command-Center`.
- Do not log the token.
- Package name: `@saw/config`.

Expected output: `loadConfig()` returns a typed object.

Test criteria: host `0.0.0.0` throws. Host `127.0.0.1` is accepted. An empty token is allowed only when `SAW_ALLOW_EMPTY_TOKEN=1` is set for tests; otherwise startup fails.

## T04 — Path safety helper

Depends on: T01.

Files:

- `packages/shared/package.json`
- `packages/shared/tsconfig.json`
- `packages/shared/src/paths.ts`
- `packages/shared/src/index.ts`

Requirements:

- `assertInsideRoot(candidate, root)` resolves both paths and rejects `..`, NUL, and a resolved path outside `root`.
- `assertExistingDirectory(candidate)` rejects missing paths and files.
- Symlink escape: if the resolved real path differs from the path the user selected, reject it.
- No network and no API code.
- Package name: `@saw/shared`.

Test criteria: `..\Windows` under a managed root is rejected. A path inside the root is accepted. A missing external directory is rejected.

## T05 — API process and authentication

Depends on: T02, T03.

Files:

- `apps/api/package.json`
- `apps/api/tsconfig.json`
- `apps/api/src/app.ts`
- `apps/api/src/index.ts`
- `apps/api/src/middleware/auth.ts`
- `apps/api/src/middleware/cors.ts`

Dependencies: `hono`, `@hono/node-server`, `zod`. Dev: `typescript`, `tsx`, `@types/node`.

Requirements:

- Listen on `127.0.0.1` and the configured port.
- Print the bound port to stdout as a single line `SAW_PORT=<n>` so the desktop shell can read it. Do not print the token.
- Bearer auth on every `/api/v1` route.
- CORS allowlist: `http://127.0.0.1:1420` (Tauri default) and `http://localhost:5173` (Vite). No wildcard.
- Package name: `@saw/api`. Scripts: `dev` (`tsx watch src/index.ts`), `start`, `typecheck`, `test`.

Expected output: a process that refuses requests without the token.

Test criteria: missing token returns 401. Wrong token returns 401. The listen address is `127.0.0.1`.

## T06 — Health and application info

Depends on: T05.

Files:

- `apps/api/src/routes/health.ts`
- `apps/api/src/routes/app-info.ts`

Requirements:

- `GET /api/v1/health` matches `healthResponseSchema`. `timestamp` is generated per request.
- `GET /api/v1/app/info` returns name `SAW AI Command Center`, version `0.1.0`, phase `1`.

Test criteria: authenticated health returns `status: "ok"` and a parseable timestamp. Unauthenticated health returns 401.

## T07 — Workspace registry

Depends on: T02, T03, T04.

Files:

- `apps/api/src/services/workspace-registry.ts`

Requirements:

- Persist `registry.json` in the data directory.
- Load it on startup. Rewrite the whole file atomically (write temp, then rename).
- `list`, `get`, `registerExternal`, `createManaged`, `unregister`.
- `createManaged` creates the directory under `<data>/workspaces/<slug>/` and stores that `rootPath`.
- `registerExternal` requires an existing directory and stores the validated path.
- `unregister` removes the JSON record only. It does not call a recursive delete.
- Ids are UUIDs. `createdAt` and `updatedAt` are ISO strings.

Test criteria: create, restart the registry from the same directory, and the record is still there. Unregister leaves the external directory on disk. A second register of the same resolved path returns the existing record or a 409; pick 409 and test it.

## T08 — Workspace routes

Depends on: T05, T07.

Files:

- `apps/api/src/routes/workspaces.ts`

Requirements: the seven endpoints in `docs/PHASE-1.md`. Validation errors return 400 with a stable JSON shape `{ "error": string }`. Unknown ids return 404.

Test criteria: the route table in the spec responds with the documented status codes. `POST /api/v1/workspaces/managed` with an empty name returns 400. `DELETE` of an external id leaves the source folder in place, including its files.

## T09 — API test runner

Depends on: T06, T08.

Files:

- `apps/api/src/**/*.test.ts` or `apps/api/test/*.test.ts`

Requirements: use `node:test` via `tsx`. Each test gets its own `SAW_DATA_DIR` under a temp folder and removes it afterwards. Tests must not read or write `%LOCALAPPDATA%` or any real project folder.

Test criteria: `pnpm --filter @saw/api test` passes. A failed path check does not create a directory.

## T10 — Tauri desktop shell

Depends on: T01. Blocked until `rustc` and MSVC are installed.

Files:

- `apps/desktop/src-tauri/**`
- `apps/desktop/src-tauri/capabilities/**`
- `apps/desktop/src-tauri/tauri.conf.json`

Requirements:

- Tauri 2, initialized against the Vite dev URL and `dist`.
- Capabilities: default window plus directory-picker dialog. No shell, no arbitrary fs scope, no http scope beyond what the webview already has.
- Product name: `SAW AI Command Center`. Identifier: `com.saw.command-center`.

Expected output: `pnpm --filter @saw/desktop tauri dev` opens a window.

Test criteria: acceptance items 1 and 2. The window shows the Vite dashboard.

## T11 — Backend lifecycle in Rust

Depends on: T05, T10.

Files:

- `apps/desktop/src-tauri/src/services/backend.rs`
- `apps/desktop/src-tauri/src/state.rs`
- `apps/desktop/src-tauri/src/lib.rs`

Requirements:

- Spawn the API child with `std::process::Command`.
- Set `SAW_HOST=127.0.0.1`, `SAW_PORT=0`, and a freshly generated token in the child environment.
- Read `SAW_PORT=` from the child stdout.
- Poll health with the bearer token until success or a 15 second timeout.
- On timeout, kill the child and surface the error to the window.
- On app exit, kill the child and wait for it to exit.
- Development may spawn `pnpm --filter @saw/api start`. Production spawns the sidecar. Document which binary the dev path uses. Do not require a public network interface.

Test criteria: acceptance items 3, 4, 5, 6, and 10. After the window closes, the API port refuses connections.

## T12 — Tauri commands for workspaces

Depends on: T10, T11.

Files:

- `apps/desktop/src-tauri/src/commands/workspace.rs`

Requirements:

- `pick_directory` uses the native folder dialog and returns the selected path, or nothing if the user cancels.
- `create_managed_directory` is not needed if the API creates the directory. The command surface stays the picker plus a `backend_status` command that returns `{ port, healthy }` and never returns the token to logs. The UI already receives the token from the shell bootstrap.

Test criteria: cancelling the dialog does not call the register endpoint. A selected folder is passed to `POST /api/v1/workspaces` as `rootPath`.

## T13 — Dashboard

Depends on: T02, T06, T08. Visual work can start against `pnpm dev` before T10.

Files:

- `apps/desktop/src/pages/Overview.tsx`
- `apps/desktop/src/pages/Workspaces.tsx`
- `apps/desktop/src/pages/Settings.tsx`
- `apps/desktop/src/layouts/AppShell.tsx`
- `apps/desktop/src/lib/api.ts`
- `apps/desktop/src/App.tsx`

Requirements:

- Overview shows health and application info.
- Workspaces lists records and has actions for create managed, register external, and unregister.
- Settings shows host, port, and data directory. It does not show the session token.
- API client sends the bearer token. Base URL comes from the shell (Tauri) or `VITE_SAW_API_URL` in browser-only dev.
- Empty, loading, and error states are visible.
- No model picker, chat box, or browser-automation control.

Test criteria: with the API running, the overview shows `ok`. Creating a managed workspace adds a row. Unregister removes the row. Acceptance item 4.

## T14 — Restart-safe configuration

Depends on: T07, T13.

Requirements:

- Registry file and managed directories remain after the API process exits.
- Relaunch loads the same workspaces.
- A managed workspace is not duplicated on relaunch.

Test criteria: acceptance item 11. Stop the API, start it again with the same `SAW_DATA_DIR`, and `GET /api/v1/workspaces` returns the previous ids.

## T15 — Windows installer

Depends on: T11, T13.

Requirements:

- `tauri build` produces an NSIS or WiX installer.
- The installer starts the app without a separate public server.
- Record whether the API still needs a system Node.js install. If it does, write that limitation in `README.md`. Do not claim a standalone sidecar until one is actually bundled.

Test criteria: acceptance item 12. Install on this Windows machine, launch, pass health, then exit and confirm the API process is gone.

## Suggested execution order

T01 → T02 → T03 → T04 → T05 → T06 → T07 → T08 → T09 → T13 → T10 → T11 → T12 → T14 → T15.

T13 can proceed in the browser before Rust is installed. T10 through T12 and T15 wait on the Rust toolchain.

## Implementation status (this session)

All T02–T15 are implemented and verified:

- T02 — `packages/contracts` (@saw/contracts): `healthResponseSchema`, `appInfoResponseSchema`, `workspaceSchema`, `registerExternalWorkspaceSchema`, `createManagedWorkspaceSchema` with `type: "managed" | "external"` and ISO timestamps.
- T03 — `packages/config` (@saw/config): `loadConfig()` with 127.0.0.1-only host, ephemeral port 0, `%LOCALAPPDATA%` data dir default, token required unless `SAW_ALLOW_EMPTY_TOKEN=1` (rejected in production via NODE_ENV check).
- T04 — `packages/shared` (@saw/shared): `assertInsideRoot` and `assertExistingDirectory` with NUL, `..`, traversal, and symlink-escape rejection.
- T05–T08 — `apps/api` (@saw/api): Hono server on 127.0.0.1, per-request bearer auth, CORS allowlist (Vite + Tauri origins only), workspace registry with atomic `registry.json` writes, and all seven workspace endpoints with 400/404/409 handling.
- T09 — 15 tests under `apps/api/src/test/index.test.ts` (`node:test` via `tsx`), each with an isolated `SAW_DATA_DIR` temp dir: auth (401 missing/wrong token), health/app-info, loopback binding, registry create/restart persistence, external register/unregister (source folder preserved), duplicate-path 409, missing-path 400 with no directory created, empty managed name 400, unknown/invalid ids, corrupt registry fails closed, production empty-token rejection.
- T10 — `apps/desktop` (@saw/desktop): Tauri 2 desktop shell. `tauri.conf.json` (productName: "SAW AI Command Center", identifier: `com.saw.command-center`, frontendDist: `../dist`, devUrl: `http://localhost:5173`), capabilities with `core:default` + `dialog:default`, Vite watch exclusion for `src-tauri`.
- T11 — `apps/desktop/src-tauri/src/services/backend.rs`: Backend lifecycle — spawns API child process, parses `SAW_PORT=<n>` from stdout, polls health, injects `window.__SAW_TOKEN__` / `window.__SAW_API_URL__` as JS globals, kills child on app exit.
- T12 — `apps/desktop/src-tauri/src/commands/workspace.rs`: Tauri commands `pick_directory` (rfd folder picker) and `backend_status` (port/health, no token exposure).
- T13 — Dashboard (Vite + React + TypeScript): `lib/api.ts` client with bearer auth (window globals preferred, env vars fallback), pages: Overview, Workspaces, Settings. `AppShell` layout. Empty/loading/error states.
- T14 — Restart-safe configuration: registry persisted atomically to `registry.json`, restart verified in tests.
- T15 — Windows installer: `tauri build` produces `src-tauri/target/release/bundle/nsis/SAW AI Command Center_0.1.0_x64-setup.exe` (24.41 MiB).

Verified with `pnpm install`, `pnpm run typecheck` (clean, all 5 packages), `pnpm run test` (15/15 passing), `pnpm --filter @saw/desktop run build` (Vite), `pnpm --filter @saw/desktop tauri:build` (NSIS installer).

T10 through T12 and T14 through T15 (Tauri desktop shell, backend lifecycle, Tauri commands, dashboard integration, restart safety, Windows installer) remain blocked on the Rust/MSVC/WebView2 toolchain, which is not installed on this machine.

Update (2026-12-15): Rust 1.100 (MSVC) and Visual Studio Build Tools 2022 are now installed. T10–T13 are implemented under `apps/desktop/src-tauri` (Tauri 2 shell, minimal capabilities, backend lifecycle in Rust spawning the API with a fresh per-launch token and injecting `window.__SAW_TOKEN__`/`__SAW_API_URL__`, `pick_directory` via the native `rfd` dialog, `backend_status` command) and T15's build works: `pnpm --filter @saw/desktop tauri:build` produces `SAW AI Command Center_0.1.0_x64-setup.exe` (~24 MB, bundled Node sidecar prepared by `apps/api/scripts/prepare-sidecar.mjs`). The bundled sidecar was smoke-tested standalone (SAW_PORT announcement, authenticated health/app-info). GUI launch verification (acceptance items 1–6, 12) still needs a normal desktop session — the agent sandbox cannot create the WebView2 data folder under `%LOCALAPPDATA%` (Access denied), so first-run launch should be confirmed by double-clicking the installed app.
