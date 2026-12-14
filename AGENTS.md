# SAW AI Command Center

## Project Objective

Build a local-first multi-LLM orchestration desktop application for Windows.

## Architecture

- Desktop: Tauri 2 + Rust
- Frontend: React + Vite + TypeScript
- Backend: Hono + Node.js
- Package manager: pnpm
- Orchestration: LangGraph (future phase)
- Model routing: LiteLLM (future phase)
- Browser automation: Playwright (future phase)

The dashboard is a static Vite app. Hono runs as a separate local service. Do not add Next.js in Phase 1.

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

## Phase 1 Restrictions

- No autonomous code execution.
- No browser automation.
- No model API integration.
- Focus on desktop lifecycle, API, dashboard, and workspace management.

## Completion Requirements

- Typecheck passes.
- Build succeeds.
- Critical tests pass.
- Update documentation.
- Report all changed files.

## Where to read first

- `docs/PHASE-1.md` — locked Phase 1 specification
- `docs/PHASE-1-TASKS.md` — implementation tasks, file paths, and test criteria
- `docs/SECURITY.md` — localhost threat model
- `docs/ARCHITECTURE.md` — package boundaries
