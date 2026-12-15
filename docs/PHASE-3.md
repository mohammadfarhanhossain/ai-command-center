# Phase 3 — Orchestration

Status: locked specification. Implementation follows `PHASE-3-TASKS.md`.

## Technical adjustment

Phase 3 adds three orchestration packages behind the Phase 1 API:

- `agent-core` — LangGraph-based agent orchestration
- `model-router` — LiteLLM-based model routing
- `browser-engine` — Playwright-based browser automation

These packages sit behind the Phase 1 Hono API. They use workspace IDs from the SQLite registry. They do **not** open their own path-resolution path — all filesystem access goes through the Phase 1 API's `assertInsideRoot`/`assertExistingDirectory` guards.

## Project configuration

| Decision | Selection |
|---|---|
| Agent orchestration | LangGraph (`langgraph` npm package) |
| Model routing | LiteLLM (`litellm` npm package) |
| Browser automation | Playwright (`playwright` npm package) |
| Package layout | `packages/agent-core`, `packages/model-router`, `packages/browser-engine` |
| Runtime | Localhost only, behind Phase 1 API auth |

## Monorepo layout

```
saw-ai-command-center/
├── apps/
│   ├── desktop/          React + Vite UI + Tauri shell
│   └── api/              Hono local HTTP API (Phase 1 + 2)
├── packages/
│   ├── contracts/        Zod schemas and API types
│   ├── config/           Application configuration
│   ├── shared/           Common utilities (path safety)
│   ├── agent-core/       LangGraph agent orchestration (NEW)
│   ├── model-router/     LiteLLM model routing (NEW)
│   └── browser-engine/   Playwright browser automation (NEW)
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

## Package: agent-core

Responsibility: LangGraph-based agent orchestration.

### Files

- `packages/agent-core/package.json`
- `packages/agent-core/tsconfig.json`
- `packages/agent-core/src/index.ts`
- `packages/agent-core/src/agent.ts`
- `packages/agent-core/src/graph.ts`
- `packages/agent-core/src/types.ts`

### Requirements

- Dependency: `langgraph` only (plus `@types/node` dev).
- Export `createAgent(workspaceId: string): Agent` — creates an agent bound to a workspace ID.
- Agent type:
  ```ts
  type Agent = {
    id: string;
    workspaceId: string;
    run(input: string): Promise<{ output: string; steps: number }>;
  };
  ```
- Uses LangGraph `StateGraph` to define agent nodes and edges.
- Does **not** access the filesystem directly. All file operations go through the Phase 1 API.
- Does **not** make model API calls directly — delegates to `model-router`.
- Package name: `@saw/agent-core`.

## Package: model-router

Responsibility: LiteLLM-based model routing.

### Files

- `packages/model-router/package.json`
- `packages/model-router/tsconfig.json`
- `packages/model-router/src/index.ts`
- `packages/model-router/src/router.ts`
- `packages/model-router/src/types.ts`

### Requirements

- Dependency: `litellm` only (plus `@types/node` dev).
- Export `createRouter(config: RouterConfig): ModelRouter`.
- Router type:
  ```ts
  type ModelRouter = {
    route(model: string, messages: Message[]): Promise<{ content: string; model: string }>;
    listModels(): Promise<string[]>;
  };
  ```
- Reads API keys from environment only (never from source code or logs).
- Supports `SAW_LLM_PROVIDER` and `SAW_LLM_API_KEY` environment variables.
- Package name: `@saw/model-router`.

## Package: browser-engine

Responsibility: Playwright-based browser automation.

### Files

- `packages/browser-engine/package.json`
- `packages/browser-engine/tsconfig.json`
- `packages/browser-engine/src/index.ts`
- `packages/browser-engine/src/browser.ts`
- `packages/browser-engine/src/types.ts`

### Requirements

- Dependency: `playwright` only (plus `@types/node` dev).
- Export `createBrowser(headless?: boolean): BrowserEngine`.
- Browser engine type:
  ```ts
  type BrowserEngine = {
    navigate(url: string): Promise<void>;
    extract(selector: string): Promise<string>;
    close(): Promise<void>;
  };
  ```
- Read-only by default (Phase 4 enables write access).
- Does not open its own path-resolution path — all file saves go through Phase 1 API.
- Package name: `@saw/browser-engine`.

## Backend API integration

Phase 3 packages are libraries, not standalone services. The Phase 1 Hono API imports them as needed. No new HTTP endpoints are added in Phase 3 unless a future task requires them.

## Constraints

- No autonomous code execution (Phase 4 restriction).
- No secrets in source code or logs.
- No direct filesystem access from Phase 3 packages — use Phase 1 API path guards.
- Phase 3 packages do not open their own network ports — they run inside the API process.
- Strict TypeScript, Zod validation at API boundaries.

## Phase 3 acceptance criteria

| # | Criterion |
|---|---|
| 1 | `packages/agent-core` created with LangGraph dependency |
| 2 | `packages/model-router` created with LiteLLM dependency |
| 3 | `packages/browser-engine` created with Playwright dependency |
| 4 | All three packages typecheck independently |
| 5 | All three packages are importable from `@saw/api` |
| 6 | No new HTTP endpoints added (Phase 3 is library-only) |
| 7 | Existing Phase 1 and Phase 2 tests still pass |
| 8 | Typecheck passes for all packages |
