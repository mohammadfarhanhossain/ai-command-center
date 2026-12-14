# Architecture

SAW AI Command Center is a Windows desktop app. Three processes cooperate:

1. **Tauri / Rust** owns the window, the file picker, managed-directory creation, and the backend child process.
2. **React + Vite** renders the dashboard inside that window. It is a static frontend.
3. **Hono on Node.js** is the local HTTP API. It is not part of the Vite dev server and it is not Next.js.

```text
Desktop window (WebView2)
  React dashboard
    |  Bearer token, http://127.0.0.1:<port>
    v
Hono API (child process)
    |  validated paths only
    v
JSON workspace registry + managed workspace directories
```

## Package boundaries

| Path | May do | Must not do |
| --- | --- | --- |
| `packages/contracts` | Zod schemas and inferred types | I/O, React, Hono |
| `packages/config` | Read environment, resolve data directories | Start processes, touch user projects |
| `packages/shared` | Path safety helpers used by the API | Embed secrets, import Tauri |
| `apps/api` | HTTP, auth, workspace registry | Bind non-loopback, delete external projects |
| `apps/desktop` | UI and Tauri commands | Call the filesystem directly from React |

`agent-core`, `model-router`, and `browser-engine` are not packages yet.

## Persistence

Phase 1 stores the workspace registry as JSON under the application data directory:

```text
%LOCALAPPDATA%/SAW-AI-Command-Center/registry.json
```

Managed workspace folders live beside it:

```text
%LOCALAPPDATA%/SAW-AI-Command-Center/workspaces/<slug>/
```

The repo `storage/` directory is for local development artifacts only. It is not the user data directory.

Phase 2 replaces the JSON registry with SQLite. The workspace entity in `packages/contracts` stays the API shape so that swap does not change the dashboard.

## Process lifecycle

The Rust shell generates the port and session token, starts `apps/api`, polls `/api/v1/health` with the bearer token, then opens the window. On exit it terminates the child. If the health check fails, the window shows the startup error and the child is stopped.

In development, before Tauri exists, `pnpm dev` starts the API and Vite separately. That mode does not satisfy the desktop launch or shutdown acceptance tests.

## Later phases

LangGraph, LiteLLM, and Playwright attach behind the API. They consume workspace ids from the registry. They do not gain a second way to resolve filesystem paths.
