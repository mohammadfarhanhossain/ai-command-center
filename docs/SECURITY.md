# Security

The API is a localhost service. Localhost binding does not stop another local program, a browser page, or a DNS-rebinding attack from calling it. Phase 1 treats that as in scope.

## Controls

| Control | Rule |
| --- | --- |
| Bind address | `127.0.0.1` only. Startup fails if `SAW_HOST` is anything else. |
| Port | Assigned by the OS (`SAW_PORT=0`) except in tests. |
| Authentication | Random token per launch. Header: `Authorization: Bearer <token>`. |
| Coverage | Every `/api/v1` route requires the token, including health. |
| CORS | Allow only the Vite dev origin and the Tauri webview origin. |
| Validation | Zod on every body, query, and path parameter. |
| Paths | Reject empty paths, NUL bytes, `..` segments, and symlink escapes. |
| External unregister | Delete the registry row only. Do not delete or move the folder. |
| Managed create | Create only under the application workspaces directory. |
| Capabilities | Tauri permissions are the window, the directory picker, and the commands this phase adds. |
| Logs | Do not log the session token or full environment. |
| Secrets | No browser cookies, passwords, or model API keys in the Phase 1 registry. |

## Token handling

The desktop shell creates the token in memory and passes it to the child environment and the webview. Do not commit a token. Do not print it in test output. `.env.example` leaves `SAW_SESSION_TOKEN` empty.

## Path checks

Before any filesystem call:

1. Reject NUL bytes and empty strings.
2. Resolve the candidate path.
3. For a managed workspace, require the resolved path to stay inside the managed workspaces root.
4. For an external workspace, require an existing directory. Do not follow a symlink to a different path than the user selected; compare the resolved path with the selected path and reject a mismatch.
5. Return a validation error. Do not create or delete anything on failure.

## Threats deferred

OS-level sandboxing of a future code executor, model-provider credentials, and browser profile isolation are not Phase 1. Do not store placeholder secrets for them.
