# Phase 2 implementation tasks

Hand this file to a coding agent one task at a time. Do not start a task until the tasks it depends on are done. Do not add LangGraph, LiteLLM, Playwright, or autonomous editing while executing this list.

Shared rules for every task:

- Strict TypeScript.
- Zod for every API boundary. Schemas live in `packages/contracts`.
- No new dependency unless the task names it.
- No secrets in source or logs.
- Report the files changed and how the task was verified.

## T01 — Add better-sqlite3 dependency

Depends on: PHASE-1 complete.

Files:

- `apps/api/package.json`

Requirements:

- Add `better-sqlite3` as a dependency of `@saw/api`.
- Add `@types/better-sqlite3` as a dev dependency.
- `pnpm install` exits 0.

Test criteria: `pnpm install` exits 0. `pnpm --filter @saw/api typecheck` passes (types resolve).

## T02 — File browsing contracts

Depends on: PHASE-1 complete.

Files:

- `packages/contracts/src/browse.ts`
- `packages/contracts/src/index.ts` (re-export)

Requirements:

- Export `browseResponseSchema` and type `BrowseResponse`.
- Shape:
  ```ts
  {
    workspaceId: string; // uuid
    path: string;        // relative path within workspace, default ""
    entries: Array<{
      name: string;
      type: "file" | "directory";
      size?: number;     // present only for files
    }>;
  }
  ```
- Export `browseQuerySchema` for optional `path` query parameter (string, default "").
- Package name: `@saw/contracts` (unchanged).

Test criteria: `pnpm --filter @saw/contracts typecheck` passes. Schema rejects entries with invalid `type`.

## T03 — SQLite workspace registry

Depends on: T01, T02.

Files:

- `apps/api/src/services/workspace-registry.ts` (rewrite)
- `apps/api/src/services/sqlite.ts` (new, optional helper)

Requirements:

- Replace JSON `registry.json` with SQLite file `registry.sqlite` in `dataDir`.
- Table `workspaces(id, name, type, root_path, created_at, updated_at)`.
- `list`, `get`, `registerExternal`, `createManaged`, `unregister` with identical signatures and behavior to Phase 1.
- `createManaged` creates the directory under `<data>/workspaces/<slug>/`.
- `registerExternal` requires an existing directory (`assertExistingDirectory`).
- `unregister` removes the SQLite row only. Never deletes files on disk.
- Ids are UUIDs. Timestamps are ISO strings.
- On startup, if `registry.sqlite` does not exist, create it empty. If `registry.json` exists from Phase 1, leave it untouched (no auto-migration).
- Fail closed: if SQLite file is corrupt, throw and do not start empty.

Test criteria: `pnpm --filter @saw/api test` passes (existing tests adapted to SQLite). Create → restart registry → same records returned. Unregister leaves external folder intact.

## T04 — Browse endpoint

Depends on: T02, T03.

Files:

- `apps/api/src/routes/browse.ts` (new)
- `apps/api/src/routes/index.ts` (add browse route)

Requirements:

- `GET /api/v1/workspaces/:id/browse`
- Query param `path` (optional, default `""`), validated by `browseQuerySchema`.
- Resolve `<rootPath>/<path>` and validate with `assertInsideRoot(rootPath, candidate)`.
- Reject `..`, NUL bytes, symlink escape with 400.
- List directory entries (name, type, size for files).
- Unknown workspace id returns 404.
- Browse is read-only: no write/delete operations.

Test criteria: browse root returns entries. Browse subdirectory works. Browse with `..` returns 400. Browse outside root returns 400. Unknown id returns 404.

## T05 — Phase 2 API tests

Depends on: T03, T04.

Files:

- `apps/api/src/test/index.test.ts` (extend)

Requirements:

- Existing Phase 1 tests adapted to SQLite backend (all must still pass).
- New tests: SQLite persistence across registry restart, browse root listing, browse path traversal rejection (400), browse outside root (400), unknown browse id (404), unregister preserves files.

Test criteria: `pnpm --filter @saw/api test` passes (all tests).

## T06 — Typecheck, build, tests

Depends on: T05.

Requirements:

- `pnpm run typecheck` passes (all packages).
- `pnpm run test` passes.
- `pnpm --filter @saw/api test` passes.
- `pnpm --filter @saw/desktop run build` passes (Vite).

Test criteria: all commands exit 0.

## Suggested execution order

T01 → T02 → T03 → T04 → T05 → T06.

Do not start Phase 3.
