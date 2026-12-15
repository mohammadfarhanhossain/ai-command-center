import { Hono } from "hono";
import { z } from "zod";
import {
  gitStatusRequestSchema,
  gitStatusResponseSchema,
  gitDiffRequestSchema,
  gitDiffResponseSchema,
  gitCommitRequestSchema,
  gitCommitResponseSchema,
  gitBranchRequestSchema,
  gitBranchResponseSchema,
  gitWorktreeRequestSchema,
  gitWorktreeResponseSchema,
} from "@saw/contracts";
import { WorkspaceRegistry, NotFoundError } from "../services/workspace-registry.js";
import {
  gitStatus,
  gitDiff,
  gitCommit,
  gitBranch,
  gitWorktree,
  GitError,
} from "../services/git.js";

const IdParams = z.object({ id: z.string().uuid() });

type ReqLike = {
  param: (name: string) => string | undefined;
  query: (name: string) => string | undefined | string[];
  json: () => Promise<unknown>;
};

type CtxLike = {
  json: (body: unknown, status?: number) => Response;
};

function parseId(c: { req: ReqLike }): string | null {
  const result = IdParams.safeParse({ id: c.req.param("id") });
  if (!result.success) {
    return null;
  }
  return result.data.id;
}

function badRequest(c: CtxLike, message: string): Response {
  return c.json({ error: message }, 400);
}

function forbidden(c: CtxLike, message: string): Response {
  return c.json({ error: message }, 403);
}

function mapGitError(c: CtxLike, e: unknown): Response {
  if (e instanceof GitError) {
    return c.json({ error: e.message }, e.status);
  }
  if (e instanceof NotFoundError) {
    return c.json({ error: e.message }, 404);
  }
  return c.json({ error: "internal error" }, 500);
}

export function createGitRoute(registry: WorkspaceRegistry) {
  const route = new Hono();

  route.get("/:id/git/status", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = gitStatusRequestSchema.safeParse({ cwd: c.req.query("cwd") });
    if (!parsed.success) {
      return badRequest(c, "invalid query parameters");
    }

    try {
      const result = await gitStatus(registry, id, parsed.data);
      gitStatusResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapGitError(c, e);
    }
  });

  route.get("/:id/git/diff", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = gitDiffRequestSchema.safeParse({
      cwd: c.req.query("cwd"),
      cached: c.req.query("cached") === "true",
    });
    if (!parsed.success) {
      return badRequest(c, "invalid query parameters");
    }

    try {
      const result = await gitDiff(registry, id, parsed.data);
      gitDiffResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapGitError(c, e);
    }
  });

  route.post("/:id/git/commit", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = gitCommitRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }

    try {
      const result = await gitCommit(registry, id, parsed.data);
      gitCommitResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapGitError(c, e);
    }
  });

  route.post("/:id/git/branch", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = gitBranchRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }

    try {
      const result = await gitBranch(registry, id, parsed.data);
      gitBranchResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapGitError(c, e);
    }
  });

  route.post("/:id/git/worktree", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = gitWorktreeRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }

    try {
      const result = await gitWorktree(registry, id, parsed.data);
      gitWorktreeResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapGitError(c, e);
    }
  });

  return route;
}
