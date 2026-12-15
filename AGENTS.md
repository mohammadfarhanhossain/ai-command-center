# AI Command Center

## Project Objective

Build a local-first multi-LLM orchestration desktop application for Windows.

## Architecture

- Desktop: Tauri 2 + Rust
- Frontend: React + Vite + TypeScript
- Backend: Hono + Node.js
- Package manager: pnpm
- Orchestration: LangGraph (Phase 3)
- Model routing: LiteLLM (Phase 3)
- Browser automation: Playwright (Phase 3)

The dashboard is a static Vite app. Hono runs as a separate local service. Do not add Next.js in Phase 1, 2, or 3.

## Development Rules

1. Use strict TypeScript.
2. Use modular architecture.
3. Validate API input using Zod.
4. Keep shared contracts in `packages/contracts`.
5. Do not introduce unnecessary dependencies.
6. Never expose the local backend to public interfaces.
7. Keep secrets out of source code and logs.
8. Never delete user project files without approval.
9. Keep Tauri capabilities minimal.
10. Write tests for critical functionality.

## Workspace Rules

- Support managed workspaces.
- Support external workspaces.
- Never delete external projects when unregistering them.
- Validate paths before filesystem operations.
- Workspace write access requires explicit per-workspace permission (`write_enabled`).

## Phase 1 — Complete

All T01–T15 implemented and verified:
- Typecheck passes (all packages)
- 15 API tests pass
- Vite build + Tauri NSIS installer build succeed
- Installer: `apps/desktop/src-tauri/target/release/bundle/nsis/AI Command Center_0.1.0_x64-setup.exe`

## Phase 2 — Complete

All T01–T06 implemented and verified:
- JSON registry replaced with SQLite (`registry.sqlite`)
- Read-only workspace browse endpoint (`GET /api/v1/workspaces/:id/browse`)
- Typecheck passes (all packages)
- Tests pass (Phase 1 + 2)
- Vite build + Tauri NSIS installer build succeed

## Phase 3 — Complete

All T01–T06 implemented and verified:
- `packages/agent-core` — LangGraph-based agent orchestration
- `packages/model-router` — LiteLLM-based model routing
- `packages/browser-engine` — Playwright-based browser automation
- All three packages typecheck and test independently
- Wired behind Phase 1 API (no new HTTP endpoints)

## Phase 4 — Complete

- Local executor: explicit write permission per workspace
- File write/delete endpoints (`PUT/DELETE /api/v1/workspaces/:id/file`, `POST/DELETE /api/v1/workspaces/:id/directory`)
- `write_enabled` column in SQLite registry (default off)
- Path safety via `assertInsideRoot` — traversal, NUL, symlink escape rejected
- Unregister never deletes external workspace files

## Phase 5 — Complete

- Terminal execution: `POST /api/v1/workspaces/:id/execute` (requires `write_enabled`)
- Git integration: status/diff/commit/branch/worktree endpoints (require `write_enabled`)

## Phase 6 — Complete

- Code review: `POST /api/v1/workspaces/:id/review`
- Test generation/run: `POST /api/v1/workspaces/:id/review/tests/generate|run`
- Fix loop: `POST /api/v1/workspaces/:id/review/fix-loop`

## Phase 7 — Production readiness (in progress)

- Audit logging: `AuditLogService` (SQLite `audit_logs`, max 10k entries), audit
  middleware on all `/api/v1/*` requests, `GET /api/v1/audit/logs` and
  `GET /api/v1/workspaces/:id/audit/logs`
- `@saw/*` packages build real JS to `dist/` (`exports.default` → `dist/index.js`);
  relative imports use explicit `.js` extensions for plain-Node ESM
- Sidecar bundling: `pnpm deploy --prod --config.node-linker=hoisted` in
  `scripts/prepare-sidecar.mjs`; Tauri resources mapped to the resource root
  (`node.exe`, `server.mjs`, `api-dist/`, `node_modules/`, `package.json`)
- Verified: typecheck (9 packages), all tests (`pnpm -r test`: api 50,
  agent-core/model-router/browser-engine 3 each), root build, sidecar boot
  smoke test (health + audit endpoints from the bundled `resources/` layout),
  NSIS installer build (30.33 MiB)
  (`apps/desktop/src-tauri/target/release/bundle/nsis/AI Command Center_0.1.0_x64-setup.exe`),
  installer contents verified against the generated NSIS script
  (`target/release/nsis/x64/installer.nsi`)
- Bundled `node_modules` pruned to ~55 MB (dev tooling and better-sqlite3
  build intermediates removed in `prepare-sidecar.mjs`)
- Remaining: installed-app runtime verification on a desktop machine
  (GUI launch + silent install unverifiable in a non-interactive shell —
  Tauri setup fails with AccessDenied before app code runs, and the NSIS
  script's WebView2/download paths check out for present runtimes; the exact
  spawn command `node.exe server.mjs` is smoke-tested from the bundled layout)

## Completion Requirements

- Typecheck passes.
- Build succeeds.
- Critical tests pass.
- Update documentation.
- Report all changed files.

## Where to read first

- `docs/PHASE-1.md` — locked Phase 1 specification
- `docs/PHASE-1-TASKS.md` — Phase 1 implementation tasks
- `docs/PHASE-2.md` — Phase 2 specification
- `docs/PHASE-2-TASKS.md` — Phase 2 implementation tasks
- `docs/PHASE-3.md` — Phase 3 specification
- `docs/PHASE-3-TASKS.md` — Phase 3 implementation tasks
- `docs/PHASE-4.md` — Phase 4 specification
- `docs/PHASE-4-TASKS.md` — Phase 4 implementation tasks
- `docs/SECURITY.md` — localhost threat model
- `docs/ARCHITECTURE.md` — package boundaries
