# Phase 3 implementation tasks

Hand this file to a coding agent one task at a time. Do not start a task until the tasks it depends on are done. Do not add autonomous code execution, model API integration beyond LiteLLM routing, or browser write access beyond read-only.

Shared rules for every task:

- Strict TypeScript.
- Zod for every API boundary. Schemas live in `packages/contracts`.
- No new dependency unless the task names it.
- No secrets in source or logs.
- Report the files changed and how the task was verified.

## T01 — Create packages/agent-core skeleton

Depends on: PHASE-2 complete.

Files:

- `packages/agent-core/package.json`
- `packages/agent-core/tsconfig.json`
- `packages/agent-core/src/index.ts`
- `packages/agent-core/src/agent.ts`
- `packages/agent-core/src/graph.ts`
- `packages/agent-core/src/types.ts`

Dependencies: `langgraph` only. Dev: `typescript`, `@types/node`.

Requirements:

- Export `createAgent(workspaceId: string): Agent`.
- Agent type:
  ```ts
  type Agent = {
    id: string;
    workspaceId: string;
    run(input: string): Promise<{ output: string; steps: number }>;
  };
  ```
- Uses LangGraph `StateGraph` to define agent nodes and edges.
- Does not access the filesystem directly.
- Does not make model API calls directly (delegates to model-router).
- Package name: `@saw/agent-core`. Scripts: `build`, `typecheck`, `test`.

Test criteria: `pnpm --filter @saw/agent-core typecheck` passes. `createAgent` returns an object with `id`, `workspaceId`, and `run` method.

## T02 — Create packages/model-router skeleton

Depends on: PHASE-2 complete.

Files:

- `packages/model-router/package.json`
- `packages/model-router/tsconfig.json`
- `packages/model-router/src/index.ts`
- `packages/model-router/src/router.ts`
- `packages/model-router/src/types.ts`

Dependencies: `litellm` only. Dev: `typescript`, `@types/node`.

Requirements:

- Export `createRouter(config: RouterConfig): ModelRouter`.
- Router type:
  ```ts
  type ModelRouter = {
    route(model: string, messages: Message[]): Promise<{ content: string; model: string }>;
    listModels(): Promise<string[]>;
  };
  ```
- Reads API keys from environment only (`SAW_LLM_API_KEY`, `SAW_LLM_PROVIDER`).
- Never logs API keys.
- Package name: `@saw/model-router`. Scripts: `build`, `typecheck`, `test`.

Test criteria: `pnpm --filter @saw/model-router typecheck` passes. `createRouter` returns an object with `route` and `listModels` methods.

## T03 — Create packages/browser-engine skeleton

Depends on: PHASE-2 complete.

Files:

- `packages/browser-engine/package.json`
- `packages/browser-engine/tsconfig.json`
- `packages/browser-engine/src/index.ts`
- `packages/browser-engine/src/browser.ts`
- `packages/browser-engine/src/types.ts`

Dependencies: `playwright` only. Dev: `typescript`, `@types/node`.

Requirements:

- Export `createBrowser(headless?: boolean): BrowserEngine`.
- Browser engine type:
  ```ts
  type BrowserEngine = {
    navigate(url: string): Promise<void>;
    extract(selector: string): Promise<string>;
    close(): Promise<void>;
  };
  ```
- Read-only by default (no file writes, no form submissions).
- Package name: `@saw/browser-engine`. Scripts: `build`, `typecheck`, `test`.

Test criteria: `pnpm --filter @saw/browser-engine typecheck` passes. `createBrowser` returns an object with `navigate`, `extract`, and `close` methods.

## T04 — Wire Phase 3 packages behind Phase 1 API

Depends on: T01, T02, T03.

Files:

- `apps/api/src/index.ts` (import Phase 3 packages, no new routes)
- `apps/api/package.json` (add workspace dependencies)

Requirements:

- `@saw/api` imports `@saw/agent-core`, `@saw/model-router`, `@saw/browser-engine` as workspace dependencies.
- No new HTTP endpoints added in Phase 3.
- Phase 3 packages are available for use by the API but not exposed as endpoints yet.
- Package name: `@saw/api` (unchanged).

Test criteria: `pnpm --filter @saw/api typecheck` passes. All three Phase 3 packages are importable from the API entry point.

## T05 — Write tests for Phase 3 packages

Depends on: T01, T02, T03, T04.

Files:

- `packages/agent-core/src/*.test.ts`
- `packages/model-router/src/*.test.ts`
- `packages/browser-engine/src/*.test.ts`

Requirements:

- Each package has its own test file(s).
- Tests use `node:test` via `tsx`.
- agent-core tests: `createAgent` returns correct shape, `run` method exists.
- model-router tests: `createRouter` returns correct shape, reads env vars.
- browser-engine tests: `createBrowser` returns correct shape.
- No real model API calls or browser launches in tests (mock or skip).

Test criteria: `pnpm --filter @saw/agent-core test`, `pnpm --filter @saw/model-router test`, `pnpm --filter @saw/browser-engine test` all pass.

## T06 — Typecheck, tests, build

Depends on: T05.

Requirements:

- `pnpm run typecheck` passes (all packages including Phase 3).
- `pnpm run test` passes (all packages).
- `pnpm --filter @saw/api test` passes (Phase 1 + 2 tests still pass).
- `pnpm --filter @saw/desktop run build` passes (Vite).

Test criteria: all commands exit 0.

## Suggested execution order

T01 → T02 → T03 → T04 → T05 → T06.

Do not start Phase 4.
