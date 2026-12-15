import { Hono } from "hono";
import { z } from "zod";
import {
  writeFileSync,
  rmSync,
  rmdirSync,
  mkdirSync,
  statSync,
  existsSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";
import {
  writeFileRequestSchema,
  writeFileResponseSchema,
  deleteFileRequestSchema,
  deleteFileResponseSchema,
  createDirectoryRequestSchema,
  directoryResponseSchema,
  type WriteFileRequest,
  type DeleteFileRequest,
  type CreateDirectoryRequest,
} from "@saw/contracts";
import { assertInsideRoot } from "@saw/shared";
import { WorkspaceRegistry, NotFoundError } from "../services/workspace-registry.js";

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

function mapRegistryError(c: CtxLike, e: unknown): Response {
  if (e instanceof NotFoundError) return c.json({ error: e.message }, 404);
  return c.json({ error: "internal error" }, 500);
}

function requireWriteEnabled(c: CtxLike, registry: WorkspaceRegistry, id: string): Response | null {
  if (!registry.isWriteEnabled(id)) {
    return forbidden(c, "Write permission is not enabled for this workspace");
  }
  return null;
}

function resolveWorkspacePath(rootPath: string, relativePath: string): { resolved: string; error: string | null } {
  const candidate = join(rootPath, relativePath);
  let resolved: string;
  try {
    resolved = assertInsideRoot(candidate, rootPath);
  } catch {
    return { resolved: "", error: "path is outside workspace root" };
  }
  return { resolved, error: null };
}

export function createFilesRoute(registry: WorkspaceRegistry) {
  const route = new Hono();

  route.put("/:id/file", async (c) => {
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

    const permErr = requireWriteEnabled(c, registry, id);
    if (permErr) return permErr;

    const parsed = writeFileRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }
    const { path: relativePath, content } = parsed.data;

    const { resolved, error } = resolveWorkspacePath(record.rootPath, relativePath);
    if (error) return badRequest(c, error);

    // Ensure parent directory exists.
    const parentDir = resolve(resolved, "..");
    if (!existsSync(parentDir)) {
      mkdirSync(parentDir, { recursive: true });
    }

    writeFileSync(resolved, content, "utf8");
    const stat = statSync(resolved);

    const response: { ok: boolean; path: string; size: number } = {
      ok: true,
      path: relativePath,
      size: stat.size,
    };
    writeFileResponseSchema.parse(response);
    return c.json(response, 200);
  });

  route.delete("/:id/file", async (c) => {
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

    const permErr = requireWriteEnabled(c, registry, id);
    if (permErr) return permErr;

    const parsed = deleteFileRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }
    const { path: relativePath } = parsed.data;

    const { resolved, error } = resolveWorkspacePath(record.rootPath, relativePath);
    if (error) return badRequest(c, error);

    if (!existsSync(resolved)) {
      return badRequest(c, "path does not exist");
    }

    const stat = statSync(resolved);
    if (!stat.isFile()) {
      return badRequest(c, "path is not a file");
    }

    rmSync(resolved, { force: true });

    const response: { ok: boolean; path: string } = {
      ok: true,
      path: relativePath,
    };
    deleteFileResponseSchema.parse(response);
    return c.json(response, 200);
  });

  route.post("/:id/directory", async (c) => {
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

    const permErr = requireWriteEnabled(c, registry, id);
    if (permErr) return permErr;

    const parsed = createDirectoryRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }
    const { path: relativePath } = parsed.data;

    const { resolved, error } = resolveWorkspacePath(record.rootPath, relativePath);
    if (error) return badRequest(c, error);

    mkdirSync(resolved, { recursive: true });

    const response: { ok: boolean; path: string } = {
      ok: true,
      path: relativePath,
    };
    directoryResponseSchema.parse(response);
    return c.json(response, 201);
  });

  route.delete("/:id/directory", async (c) => {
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

    const permErr = requireWriteEnabled(c, registry, id);
    if (permErr) return permErr;

    const parsed = deleteFileRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }
    const { path: relativePath } = parsed.data;

    const { resolved, error } = resolveWorkspacePath(record.rootPath, relativePath);
    if (error) return badRequest(c, error);

    if (!existsSync(resolved)) {
      return badRequest(c, "path does not exist");
    }

    const stat = statSync(resolved);
    if (!stat.isDirectory()) {
      return badRequest(c, "path is not a directory");
    }

    // Only delete if empty (rmdirSync throws on non-empty directories).
    try {
      rmdirSync(resolved);
    } catch {
      return badRequest(c, "directory is not empty");
    }

    const response: { ok: boolean; path: string } = {
      ok: true,
      path: relativePath,
    };
    directoryResponseSchema.parse(response);
    return c.json(response, 200);
  });

  route.post("/:id/write/enable", (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }
    try {
      registry.enableWrite(id);
    } catch (e) {
      return mapRegistryError(c, e);
    }
    return c.json({ ok: true }, 200);
  });

  route.post("/:id/write/disable", (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }
    try {
      registry.disableWrite(id);
    } catch (e) {
      return mapRegistryError(c, e);
    }
    return c.json({ ok: true }, 200);
  });

  return route;
}
