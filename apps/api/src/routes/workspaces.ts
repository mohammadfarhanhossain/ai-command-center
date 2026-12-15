import { Hono } from "hono";
import { z } from "zod";
import {
  registerExternalWorkspaceSchema,
  createManagedWorkspaceSchema,
} from "@saw/contracts";
import { WorkspaceRegistry, ConflictError, NotFoundError, ValidationError } from "../services/workspace-registry.js";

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

async function parseBody<T>(c: { req: ReqLike }, schema: z.ZodType<T>): Promise<T | null> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return null;
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    return null;
  }
  return result.data;
}

function zodErrorMessage(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "root";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}

function badRequest(c: CtxLike, message: string): Response {
  return c.json({ error: message }, 400);
}

function mapRegistryError(c: CtxLike, e: unknown): Response {
  if (e instanceof ValidationError) return c.json({ error: e.message }, 400);
  if (e instanceof NotFoundError) return c.json({ error: e.message }, 404);
  if (e instanceof ConflictError) return c.json({ error: e.message }, 409);
  return c.json({ error: "internal error" }, 500);
}

export function createWorkspacesRoute(registry: WorkspaceRegistry) {
  const route = new Hono();

  route.get("/", (c) => {
    return c.json({ workspaces: registry.list() }, 200);
  });

  route.post("/", async (c) => {
    const parsed = await parseBody(c, registerExternalWorkspaceSchema);
    if (parsed === null) {
      return badRequest(c, "invalid request body");
    }
    try {
      const record = registry.registerExternal(parsed);
      return c.json(record, 201);
    } catch (e) {
      return mapRegistryError(c, e);
    }
  });

  route.get("/:id", (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }
    try {
      return c.json(registry.get(id), 200);
    } catch (e) {
      return mapRegistryError(c, e);
    }
  });

  route.delete("/:id", (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }
    try {
      return c.json(registry.unregister(id), 200);
    } catch (e) {
      return mapRegistryError(c, e);
    }
  });

  route.post("/managed", async (c) => {
    const parsed = await parseBody(c, createManagedWorkspaceSchema);
    if (parsed === null) {
      return badRequest(c, "invalid request body");
    }
    try {
      const record = registry.createManaged(parsed);
      return c.json(record, 201);
    } catch (e) {
      return mapRegistryError(c, e);
    }
  });

  return route;
}
