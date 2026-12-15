import { Hono } from "hono";
import { z } from "zod";
import { readdirSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { browseResponseSchema, browseQuerySchema, type BrowseResponse } from "@saw/contracts";
import { assertInsideRoot } from "@saw/shared";
import { WorkspaceRegistry, NotFoundError } from "../services/workspace-registry.js";

const IdParams = z.object({ id: z.string().uuid() });

type ReqLike = {
  param: (name: string) => string | undefined;
  query: { (name: string): string | undefined; (): Record<string, string> };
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

function mapRegistryError(c: CtxLike, e: unknown): Response {
  if (e instanceof NotFoundError) return c.json({ error: e.message }, 404);
  return c.json({ error: "internal error" }, 500);
}

function listEntries(dirPath: string): BrowseResponse["entries"] {
  let entries: Array<{ name: string; type: "file" | "directory"; size?: number }>;
  try {
    const dir = readdirSync(dirPath, { withFileTypes: true });
    entries = dir.map((entry) => {
      const base: { name: string; type: "file" | "directory" } = {
        name: entry.name,
        type: entry.isDirectory() ? "directory" : "file",
      };
      if (entry.isFile()) {
        try {
          const stat = statSync(join(dirPath, entry.name));
          return { ...base, size: stat.size };
        } catch {
          return { ...base, size: 0 };
        }
      }
      return base;
    });
  } catch {
    entries = [];
  }
  return entries;
}

export function createBrowseRoute(registry: WorkspaceRegistry) {
  const route = new Hono();

  route.get("/:id/browse", (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    let record;
    try {
      record = registry.get(id);
    } catch (e) {
      return mapRegistryError(c, e);
    }

    const queryResult = browseQuerySchema.safeParse({ path: c.req.query("path") });
    if (!queryResult.success) {
      return badRequest(c, "invalid query parameters");
    }
    const relativePath = queryResult.data.path;

    const candidate = join(record.rootPath, relativePath);
    let resolved: string;
    try {
      resolved = assertInsideRoot(candidate, record.rootPath);
    } catch {
      return badRequest(c, "path is outside workspace root");
    }

    let stat;
    try {
      stat = statSync(resolved);
    } catch {
      return badRequest(c, "path does not exist");
    }

    let entries: BrowseResponse["entries"] = [];
    if (stat.isDirectory()) {
      entries = listEntries(resolved);
    }

    const response: BrowseResponse = {
      workspaceId: record.id,
      path: relativePath,
      entries,
    };
    browseResponseSchema.parse(response);
    return c.json(response, 200);
  });

  return route;
}
