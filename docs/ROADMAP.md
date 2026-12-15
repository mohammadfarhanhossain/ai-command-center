# Roadmap

## Phase 1 — Foundation and desktop shell

Complete.

- Windows desktop shell (Tauri 2)
- Local Hono API on loopback, with a per-launch token
- Dashboard: overview, workspace manager, settings
- Managed and external workspace registration
- Restart-safe registry (now SQLite-backed in Phase 2)
- Windows installer

Not in this phase: model calls, LangGraph, LiteLLM, Playwright, or writing into user projects.

## Phase 2 — Workspace data

Complete.

- Replace the JSON registry with SQLite
- Workspace browsing beyond the registry record (read-only)
- Still no autonomous edits

## Phase 3 — Orchestration

Complete.

- `agent-core` with LangGraph
- `model-router` with LiteLLM
- `browser-engine` with Playwright

These sit behind the Phase 1 API and use workspace ids from the registry. They do not open their own path-resolution path.

## Phase 4 — Local executor

Current phase.

Explicit permission to modify code inside a workspace. External-workspace unregister still never deletes the user's folder.
