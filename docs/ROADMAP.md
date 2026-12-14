# Roadmap

## Phase 1 — Foundation and desktop shell

Current phase.

- Windows desktop shell (Tauri 2)
- Local Hono API on loopback, with a per-launch token
- Dashboard: overview, workspace manager, settings
- Managed and external workspace registration
- Restart-safe registry
- Windows installer

Not in this phase: model calls, LangGraph, LiteLLM, Playwright, or writing into user projects.

## Phase 2 — Workspace data

- Replace the JSON registry with SQLite
- Workspace browsing beyond the registry record
- Still no autonomous edits

## Phase 3 — Orchestration

Add packages only when this phase starts:

- `agent-core` with LangGraph
- `model-router` with LiteLLM
- `browser-engine` with Playwright

These sit behind the Phase 1 API and use workspace ids from the registry. They do not open their own path-resolution path.

## Phase 4 — Local executor

Explicit permission to modify code inside a workspace. External-workspace unregister still never deletes the user's folder.
