import { Hono } from "hono";
import { z } from "zod";
import {
  auditLogQuerySchema,
  auditLogResponseSchema,
  type AuditLogQuery,
} from "@saw/contracts";
import { WorkspaceRegistry, NotFoundError } from "../services/workspace-registry.js";
import { AuditLogService } from "../services/audit.js";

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

function parseQuery(c: { req: ReqLike }): AuditLogQuery | null {
  const parsed = auditLogQuerySchema.safeParse({
    workspaceId: c.req.query("workspaceId"),
    action: c.req.query("action"),
    status: c.req.query("status"),
    limit: c.req.query("limit"),
    offset: c.req.query("offset"),
  });
  if (!parsed.success) {
    return null;
  }
  return parsed.data;
}

function badRequest(c: CtxLike, message: string): Response {
  return c.json({ error: message }, 400);
}

function mapError(c: CtxLike, e: unknown): Response {
  return c.json({ error: "internal error" }, 500);
}

export function createWorkspaceAuditRoute(
  registry: WorkspaceRegistry,
  auditLog: AuditLogService
) {
  const route = new Hono();

  route.get("/:id/audit/logs", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    try {
      registry.get(id);
    } catch (e) {
      if (e instanceof NotFoundError) {
        return c.json({ error: e.message }, 404);
      }
      return mapError(c, e);
    }

    const query = parseQuery(c);
    if (query === null) {
      return badRequest(c, "invalid query parameters");
    }

    try {
      const result = auditLog.query({
        ...query,
        workspaceId: id,
      });
      auditLogResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapError(c, e);
    }
  });

  return route;
}

export function createGlobalAuditRoute(auditLog: AuditLogService) {
  const route = new Hono();

  route.get("/audit/logs", async (c) => {
    const query = parseQuery(c);
    if (query === null) {
      return badRequest(c, "invalid query parameters");
    }

    try {
      const result = auditLog.query(query);
      auditLogResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapError(c, e);
    }
  });

  return route;
}
