import { Hono } from "hono";
import { z } from "zod";
import {
  executeCommandRequestSchema,
  executeCommandResponseSchema,
  type ExecuteCommandRequest,
} from "@saw/contracts";
import { WorkspaceRegistry, NotFoundError } from "../services/workspace-registry.js";
import { executeCommand, TerminalError } from "../services/terminal.js";

const IdParams = z.object({ id: z.string().uuid() });

type ReqLike = {
  param: (name: string) => string | undefined;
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

function mapTerminalError(c: CtxLike, e: unknown): Response {
  if (e instanceof TerminalError) {
    return c.json({ error: e.message }, e.status);
  }
  if (e instanceof NotFoundError) {
    return c.json({ error: e.message }, 404);
  }
  return c.json({ error: "internal error" }, 500);
}

export function createTerminalRoute(registry: WorkspaceRegistry) {
  const route = new Hono();

  route.post("/:id/execute", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = executeCommandRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }
    const { command, cwd, timeoutMs } = parsed.data;

    try {
      const result = await executeCommand(registry, id, {
        command,
        cwd,
        timeoutMs,
      });
      executeCommandResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapTerminalError(c, e);
    }
  });

  return route;
}
