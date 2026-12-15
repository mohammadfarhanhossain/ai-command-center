# Phase 4 implementation tasks

Hand this file to a coding agent one task at a time. Do not start a task until the tasks it depends on are done. Do not add autonomous code execution beyond explicit user permission per workspace.

Shared rules for every task:

- Strict TypeScript.
- Zod for every API boundary. Schemas live in `packages/contracts`.
- No new dependency unless the task names it.
- No secrets in source or logs.
- Report the files changed and how the task was verified.

## T01 — Add file write/delete schemas to contracts

Depends on: PHASE-3 complete.

Files:

- `packages/contracts/src/files.ts` (new)
- `packages/contracts/src/index.ts` (re-export)

Requirements:

- Export `writeFileRequestSchema`, `writeFileResponseSchema`, `deleteFileRequestSchema`, `deleteFileResponseSchema`, `createDirectoryRequestSchema`, `directoryResponseSchema`.
- Shapes:
  ```ts
  // Request
  { path: string; content?: string }
  // Write response
  { ok: boolean; path: string; size?: number }
  // Delete response
  { ok: boolean; path: string }
  ```
- `path` must be a non-empty string, must not contain NUL bytes.
- Package name: `@saw/contracts` (unchanged).

Test criteria: `pnpm --filter @saw/contracts typecheck` passes. Schema rejects empty path, path with NUL bytes.

## T02 — Add write_enabled column to SQLite registry

Depends on: PHASE-3 complete, T01.

Files:

- `apps/api/src/services/workspace-registry.ts` (modify)

Requirements:

- Add `write_enabled` column (INTEGER 0/1, default 0) to `workspaces` table.
- Migration: on startup, if table exists without `write_enabled` column, add it via `ALTER TABLE`.
- `list`, `get`, `registerExternal`, `createManaged` return records with `write_enabled: boolean`.
- New methods: `enableWrite(id: string): void` and `disableWrite(id: string): void` to toggle write permission.
- `unregister` never deletes files on disk (unchanged from Phase 2/3).
- Package name: `@saw/api` (unchanged).

Test criteria: `pnpm --filter @saw/api typecheck` passes. New registry with `write_enabled` defaults to 0. `enableWrite`/`disableWrite` toggle correctly.

## T03 — Add file write/delete endpoints to API

Depends on: T01, T02.

Files:

- `apps/api/src/routes/files.ts` (new)
- `apps/api/src/routes/index.ts` (add file routes)

Requirements:

- `PUT /api/v1/workspaces/:id/file` — create or overwrite file.
  - Body: `{ path: string, content: string }` validated by `writeFileRequestSchema`.
  - Check `write_enabled` on workspace; return 403 if disabled.
  - Resolve path inside `rootPath` using `assertInsideRoot`. Reject traversal/NUL/symlink with 400.
  - Write file with `writeFileSync`. Return `{ ok: true, path, size }`.
- `DELETE /api/v1/workspaces/:id/file` — delete file.
  - Body: `{ path: string }` validated by `deleteFileRequestSchema`.
  - Check `write_enabled`; return 403 if disabled.
  - Path validation with `assertInsideRoot`.
  - Delete file with `rmSync`. Return `{ ok: true, path }`.
- `POST /api/v1/workspaces/:id/directory` — create directory.
  - Body: `{ path: string }`.
  - Check `write_enabled`; return 403 if disabled.
  - Path validation. Create with `mkdirSync(recursive: true)`.
- `DELETE /api/v1/workspaces/:id/directory` — delete empty directory.
  - Body: `{ path: string }`.
  - Check `write_enabled`; return 403 if disabled.
  - Path validation. Delete only if empty (`rmSync` with `recursive: false`, catch error if not empty).
- Unknown workspace id returns 404.
- All endpoints require bearer auth (already applied via `/api/v1/*` middleware).

Test criteria: file create/write/delete works inside workspace. Traversal rejected with 400. Write blocked when `write_enabled` is false (403). Unknown id returns 404.

## T04 — Add workspace file operations to dashboard

Depends on: T03.

Files:

- `apps/desktop/src/pages/Workspaces.tsx` (modify)
- `apps/desktop/src/lib/api.ts` (modify — add file operation methods)

Requirements:

- Workspaces page shows a toggle to enable/disable write permission per workspace.
- When write enabled, user can select a file from browse results and edit its content.
- File edit shows a text area with save/cancel.
- Delete file/directory actions require confirmation.
- API client sends bearer token for file operations.
- No file operation is possible without explicit write permission toggle.

Test criteria: (manual) Write permission toggle appears. File edit works when enabled. File operations blocked when disabled.

## T05 — Write tests for file write/delete safety

Depends on: T03.

Files:

- `apps/api/src/test/index.test.ts` (extend)

Requirements:

- New test: write file inside managed workspace, then read it back via browse.
- New test: delete file inside workspace.
- New test: path traversal (`..`) on file endpoints returns 400.
- New test: path outside root returns 400.
- New test: write blocked when `write_enabled` is false (403).
- New test: enable write, then write succeeds.
- New test: unregister does not delete external workspace files (re-verify from Phase 2).
- New test: directory create and delete (empty dir).

Test criteria: `pnpm --filter @saw/api test` passes (all tests including new file safety tests).

## T06 — Typecheck, tests, build

Depends on: T05.

Requirements:

- `pnpm run typecheck` passes (all packages).
- `pnpm run test` passes (all packages).
- `pnpm --filter @saw/api test` passes.
- `pnpm --filter @saw/desktop run build` passes (Vite).

Test criteria: all commands exit 0.

## Suggested execution order

T01 → T02 → T03 → T04 → T05 → T06.

Do not start Phase 5.
