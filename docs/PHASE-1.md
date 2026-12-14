# Phase 1 — Foundation & Desktop Shell

Status: locked specification. Implementation follows `PHASE-1-TASKS.md`.

## Technical adjustment

The desktop frontend is **React + Vite + TypeScript**, not Next.js.

Tauri ships a static frontend. A Next.js server runtime adds complexity this desktop app does not need. Hono stays a separate local service. The dashboard can move to Next.js later if a web deployment needs it. Phase 1 does not prepare that migration.

## Project configuration

| Decision | Selection |
| --- | --- |
| OS | Windows 11 |
| Desktop | Tauri 2 |
| Frontend | React + Vite + TypeScript |
| Package manager | pnpm (this machine: 12.29.0) |
| Backend | Hono + Node.js |
| Desktop core | Rust |
| Database | SQLite in Phase 2 |
| Workspace | Managed + External |
| Runtime | Localhost only |

Phase 1 persistence is a JSON registry on disk so configuration and workspace registrations survive restart. Do not add SQLite until Phase 2.

## 1. Goal

When Phase 1 is done:

1. SAW AI Command Center launches on Windows.
2. The desktop application starts the local backend service.
3. The dashboard is reachable on localhost.
4. Closing the desktop application shuts the backend down cleanly.
5. A managed workspace can be created.
6. An existing project folder can be registered as an external workspace.
7. Backend health is monitored.
8. Configuration and workspace registrations survive an application restart.

Out of scope: AI model integration, browser automation, and autonomous coding.

## 2. Monorepo

pnpm workspace. Each responsibility is its own package from the start.

```text
saw-ai-command-center/
├── apps/
│   ├── desktop/          React + Vite UI, later src-tauri/
│   └── api/              Hono local HTTP API
├── packages/
│   ├── contracts/        Zod schemas and API types
│   ├── config/           Application configuration
│   └── shared/           Common utilities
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

| Package | Responsibility |
| --- | --- |
| `apps/desktop` | Desktop UI and Rust shell |
| `apps/api` | Local HTTP API |
| `packages/contracts` | Shared Zod schemas and API types |
| `packages/config` | Application configuration |
| `packages/shared` | Common utilities |

Do not create `agent-core`, `model-router`, or `browser-engine` in Phase 1.

## 3. Desktop architecture

The Tauri Rust process owns the application lifecycle:

- Application startup
- Backend process start
- Backend health check
- Backend shutdown
- Native file picker
- Workspace directory creation for managed workspaces
- Application configuration

The frontend does not get unrestricted filesystem access. Filesystem work goes through Tauri commands.

```mermaid
flowchart TD
  launch[Launch SAW Desktop] --> runtime[Initialize Rust runtime]
  runtime --> config[Load application config]
  config --> start[Start Hono backend]
  start --> healthy{Backend healthy?}
  healthy -->|No| error[Show startup error]
  healthy -->|Yes| dashboard[Open dashboard]
  dashboard --> monitor[Monitor backend]
  monitor --> close[User closes app]
  close --> stop[Stop backend process]
  stop --> exit[Exit desktop]
```

### Backend process management

Development can run Hono as its own process. The production build bundles the backend as a packaged sidecar.

Phase 1 rules:

- Rust `std::process::Command` manages the child process.
- The backend binds a dynamic localhost port.
- Startup generates a random session token.
- Frontend API requests send that session token.
- A health endpoint is the readiness check.
- Desktop shutdown terminates the child process.

The first prototype may depend on a system Node.js runtime. The final distributable must be checked for an embedded runtime or a standalone sidecar so users do not install Node.js separately. That packaging check is an acceptance item, not a reason to add a second backend framework now.

## 4. Workspace management

### Managed workspace

The application creates the directory.

```text
%LOCALAPPDATA%/SAW-AI-Command-Center/workspaces/<name>/
```

### External workspace

The user selects an existing folder. Registration stores the path. The folder already exists.

### Entity

```ts
type Workspace = {
  id: string;
  name: string;
  type: "managed" | "external";
  rootPath: string;
  createdAt: string;
  updatedAt: string;
};
```

Phase 1 can register and browse workspaces. It does not grant an agent permission to modify code. That belongs to the local executor phase.

Unregistering an external workspace removes the registration only. It must not delete the project folder. Unregistering a managed workspace removes the registration. Phase 1 does not delete the managed directory either; deletion of managed files needs a later explicit action.

## 5. Backend API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/health` | Backend health |
| GET | `/api/v1/app/info` | Application info |
| GET | `/api/v1/workspaces` | List workspaces |
| POST | `/api/v1/workspaces` | Register external workspace |
| GET | `/api/v1/workspaces/:id` | Workspace details |
| DELETE | `/api/v1/workspaces/:id` | Unregister workspace |
| POST | `/api/v1/workspaces/managed` | Create managed workspace |

Validate the path before create or register. Every JSON body and path parameter goes through Zod.

### Health response

`timestamp` is generated at request time.

```json
{
  "status": "ok",
  "service": "saw-api",
  "version": "0.1.0",
  "timestamp": "2026-12-14T00:00:00.000Z"
}
```

### Application info

```json
{
  "name": "SAW AI Command Center",
  "version": "0.1.0",
  "phase": 1
}
```

### Register external workspace

```json
{ "name": "Invexa", "rootPath": "D:/Projects/Invexa" }
```

### Create managed workspace

```json
{ "name": "experiments" }
```

The server creates the directory and returns the `Workspace` entity. Clients do not choose `rootPath` for managed workspaces.

## 6. Security

1. Bind only `127.0.0.1`. Reject any other host.
2. Use a random port unless a test sets `SAW_PORT`.
3. Generate a random per-launch authentication token.
4. Require `Authorization: Bearer <token>` on every `/api/v1` route, including health.
5. CORS allowlist is the Vite dev origin and the Tauri origin only.
6. Tauri capabilities stay minimal: window, dialog file picker, and the commands this phase defines.
7. File picker is how the user grants a directory.
8. Reject path traversal, NUL bytes, and symlink escapes before any filesystem operation.
9. Zod validation is mandatory.
10. Do not log the session token, paths that contain secrets, or environment dumps.
11. Do not store browser cookies or passwords.

Binding to localhost is not sufficient. A browser page can still call a local service (CSRF and DNS rebinding). The per-launch bearer token is the control that blocks those calls. The token is held by the desktop shell and injected into the webview. It is not written into the repository.

## 7. Windows prerequisites

| Software | Purpose |
| --- | --- |
| Node.js LTS | Frontend and backend |
| pnpm | Monorepo package manager |
| Rust stable | Tauri backend |
| Visual Studio Build Tools | MSVC compilation |
| WebView2 Runtime | Windows desktop rendering |
| Git | Version control |

This machine already has Node.js 24.21.0, pnpm 12.29.0, and Git 2.54.0. `rustc` is not on `PATH`. Visual Studio Build Tools and WebView2 still need to be confirmed before task T10.

Rust setup, when installing:

```powershell
winget install Rustlang.Rustup
rustup default stable-msvc
rustup update
```

Visual Studio Build Tools needs the **Desktop development with C++** workload and the Windows SDK.

## 8. Phase 1 acceptance criteria

| # | Criterion |
| --- | --- |
| 1 | Windows desktop application launches |
| 2 | Dashboard renders inside the desktop application |
| 3 | Hono backend starts automatically |
| 4 | Dashboard communicates with the backend |
| 5 | Backend binds only to the loopback interface |
| 6 | Backend health monitoring works |
| 7 | Managed workspace can be created |
| 8 | External folder can be registered |
| 9 | Unregistering an external workspace preserves the original files |
| 10 | Closing the desktop application shuts down its backend process |
| 11 | Application configuration survives restart |
| 12 | Production build produces a Windows installer |

## 9. Engineering constraint

Do not add an abstraction Phase 1 does not call. Do shape API contracts, workspace boundaries, and service interfaces so later LangGraph, LiteLLM, and Playwright work does not rewrite this foundation.

## 10. Development order

1. Repository initialization — this step is started.
2. Tauri desktop shell — blocked until Rust and MSVC are installed.
3. Hono backend — health, lifecycle, authentication.
4. Dashboard — overview, workspace manager, application settings.
5. Workspace integration — managed and external registration.
6. Build and verification — tests, Windows installer, release check.
