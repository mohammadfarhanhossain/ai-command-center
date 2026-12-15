# Phase 2 — Workspace data

Status: locked specification. Implementation follows `PHASE-2-TASKS.md`.

## Technical adjustment

Phase 1 persists workspace registrations in a JSON file (`registry.json`) written atomically. Phase 2 replaces this with SQLite for structured, queryable persistence and adds read-only workspace browsing.

Do not add LangGraph, LiteLLM, Playwright, or SQLite-based autonomous editing in Phase 2. Browsing is read-only only.

## Project configuration

| Decision | Selection |
|---|---|
| Database | SQLite (via `better-sqlite3`) |
| Persistence file | `%SAW_DATA_DIR%/registry.sqlite` |
| Browsing | Read-only, path-safe, within registered workspace roots |
| Autonomous edits | Not permitted |

## Monorepo

Same layout as Phase 1:

```
saw-ai-command-center/
├── apps/
│   ├── desktop/          React + Vite UI, later src-tauri/
│   └── api/              Hono local HTTP API (SQLite-backed)
├── packages/
│   ├── contracts/        Zod schemas and API types (adds browse schemas)
│   ├── config/           Application configuration
│   └── shared/           Common utilities (path safety)
├── storage/
│   ├── workspaces/
│   ├── artifacts/
│   └── logs/
├── docs/
├── scripts/
├── AGENTS.md
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

## Database schema

Single table `workspaces`:

| Column | Type | Notes |
|---|---|---|
| id | TEXT PRIMARY KEY | UUID |
| name | TEXT NOT NULL | |
| type | TEXT NOT NULL | `"managed"` or `"external"` |
| root_path | TEXT NOT NULL | Resolved absolute path |
| created_at | TEXT NOT NULL | ISO 8601 |
| updated_at | TEXT NOT NULL | ISO 8601 |

Managed workspace directories live under `%SAW_DATA_DIR%/workspaces/<slug>/`. External workspace directories are user-selected existing folders.

No separate `files` table. Browse operations read the filesystem directly at request time, validated against the stored `root_path`.

## Backend API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Backend health (unchanged) |
| GET | `/api/v1/app/info` | Application info (unchanged) |
| GET | `/api/v1/workspaces` | List workspaces (unchanged contract) |
| POST | `/api/v1/workspaces` | Register external workspace (unchanged contract) |
| GET | `/api/v1/workspaces/:id` | Workspace details (unchanged contract) |
| DELETE | `/api/v1/workspaces/:id` | Unregister workspace (unchanged contract) |
| POST | `/api/v1/workspaces/managed` | Create managed workspace (unchanged contract) |
| GET | `/api/v1/workspaces/:id/browse` | Browse directory contents (new, read-only) |

### Browse response

```json
{
  "workspaceId": "uuid",
  "path": "/relative/path/within/workspace",
  "entries": [
    { "name": "file.txt", "type": "file", "size": 1234 },
    { "name": "subdir", "type": "directory" }
  ]
}
```

Query parameter `path` (optional, default `""`): relative path within the workspace root to browse. Must resolve inside `rootPath`. Path traversal (`..`, NUL, symlink escape) is rejected with 400.

### Constraints

- All existing Phase 1 API contracts remain unchanged. The `Workspace` entity shape is identical.
- Browse is read-only: no file creation, modification, or deletion.
- `assertInsideRoot` is used to validate browse paths against `rootPath`.
- `assertExistingDirectory` is used to validate external workspace registration (unchanged).
- Unregistering removes only the SQLite row. It never deletes files on disk.
- SQLite file replaces `registry.json`. The old `registry.json` is not auto-migrated (fresh Phase 2 installs start clean).

## Security

1. Bind only `127.0.0.1` (unchanged).
2. Per-launch bearer token on every `/api/v1` route (unchanged).
3. CORS allowlist: Vite dev origin + Tauri origin only (unchanged).
4. Tauri capabilities minimal (unchanged).
5. Reject path traversal, NUL bytes, and symlink escapes before any filesystem operation during browse.
6. Do not log session tokens or absolute user paths.
7. No write/delete operations on workspace files (read-only browse).

## Phase 2 acceptance criteria

| # | Criterion |
|---|---|
| 1 | `registry.json` replaced by `registry.sqlite` |
| 2 | All Phase 1 workspace endpoints behave identically (backed by SQLite) |
| 3 | Registry persists across API restarts via SQLite |
| 4 | Browse endpoint lists files/directories within a workspace |
| 5 | Browse rejects path traversal (`..`) with 400 |
| 6 | Browse rejects paths outside `rootPath` with 400 |
| 7 | Unregister never deletes workspace files on disk |
| 8 | All existing Phase 1 tests still pass |
| 9 | New tests cover SQLite persistence and browse safety |
| 10 | Typecheck passes, build succeeds |
