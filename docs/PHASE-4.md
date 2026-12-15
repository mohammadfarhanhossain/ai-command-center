# Phase 4 — Local Executor

Status: locked specification. Implementation follows `PHASE-4-TASKS.md`.

## Technical adjustment

Phase 4 introduces explicit permission to modify code inside workspaces. This is the first phase that allows write/delete operations on workspace files. All previous phases (1–3) were read-only for workspace file contents.

Critical safety rule from `docs/ROADMAP.md`: External-workspace unregister still never deletes the user's folder.

## Project configuration

| Decision | Selection |
|---|---|
| Write operations | Explicit user permission per workspace |
| Allowed operations | Create file, edit file, delete file, create directory, delete directory (inside workspace root only) |
| Path safety | `assertInsideRoot` + `assertExistingDirectory` from `@saw/shared` |
| External workspace protection | Unregister never deletes external folder contents |

## Monorepo layout

Same as Phase 3, plus new API endpoints in `apps/api`:

```
packages/
├── agent-core/       LangGraph (Phase 3, unchanged)
├── model-router/     LiteLLM (Phase 3, unchanged)
└── browser-engine/   Playwright (Phase 3, unchanged)
apps/
└── api/
    └── src/routes/files.ts (NEW — file write/delete endpoints)
```

## Backend API — new endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/workspaces/:id/browse` | Read-only browse (Phase 2, unchanged) |
| PUT | `/api/v1/workspaces/:id/file` | Create or overwrite a file inside workspace |
| DELETE | `/api/v1/workspaces/:id/file` | Delete a file inside workspace |
| POST | `/api/v1/workspaces/:id/directory` | Create a directory inside workspace |
| DELETE | `/api/v1/workspaces/:id/directory` | Delete an empty directory inside workspace |

### File write request

```json
{
  "path": "src/index.ts",
  "content": "console.log('hello');"
}
```

- `path`: relative path within workspace root. Must resolve inside `rootPath`. Reject `..`, NUL bytes, symlink escape with 400.
- `content`: file content to write (UTF-8 string).

### File delete request

```json
{
  "path": "src/old.ts"
}
```

Same path validation rules.

### Directory create/delete

Same path validation. Directory delete only allowed if directory is empty.

### Response shapes

Write response:
```json
{ "ok": true, "path": "src/index.ts", "size": 23 }
```

Delete response:
```json
{ "ok": true, "path": "src/old.ts" }
```

## Constraints

1. **Explicit permission**: The user must explicitly grant write permission for a workspace before file operations are allowed. This is tracked in the SQLite registry (`write_enabled` boolean, default `false`).
2. **Path safety**: All file paths validated with `assertInsideRoot(rootPath, candidate)`. Reject traversal, NUL, symlink escape.
3. **External workspace protection**: Unregistering an external workspace removes only the registry row. Never deletes files on disk — even if `write_enabled` was true.
4. **Managed workspace**: Unregistering a managed workspace removes the registry row. Phase 4 does not delete the managed directory (deletion of managed files needs explicit user action).
5. **No secrets**: Do not log file contents or paths that contain secrets.
6. **No network from file ops**: File operations are local only.

## Database schema changes

Add `write_enabled` column to `workspaces` table:

| Column | Type | Default | Notes |
|---|---|---|---|
| write_enabled | INTEGER (0/1) | 0 | 1 = user granted write permission |

## Phase 4 acceptance criteria

| # | Criterion |
|---|---|
| 1 | `PUT /api/v1/workspaces/:id/file` creates/overwrites a file inside workspace |
| 2 | `DELETE /api/v1/workspaces/:id/file` deletes a file inside workspace |
| 3 | `POST /api/v1/workspaces/:id/directory` creates a directory |
| 4 | `DELETE /api/v1/workspaces/:id/directory` deletes an empty directory |
| 5 | Path traversal (`..`) rejected with 400 on all file endpoints |
| 6 | Paths outside `rootPath` rejected with 400 |
| 7 | Write operations blocked unless `write_enabled` is true |
| 8 | Unregister never deletes external workspace files |
| 9 | Existing Phase 1–3 tests still pass |
| 10 | Typecheck passes, build succeeds |
