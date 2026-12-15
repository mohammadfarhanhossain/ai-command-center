import { Hono } from "hono";
import { z } from "zod";
import {
  reviewCodeRequestSchema,
  reviewCodeResponseSchema,
  generateTestsRequestSchema,
  generateTestsResponseSchema,
  runTestsRequestSchema,
  runTestsResponseSchema,
  fixLoopRequestSchema,
  fixLoopResponseSchema,
} from "@saw/contracts";
import { WorkspaceRegistry, NotFoundError } from "../services/workspace-registry.js";
import {
  reviewCode,
  generateTests,
  runTests,
  fixLoop,
  ReviewError,
} from "../services/review.js";

const IdParams = z.object({ id: z.string().uuid() });

type ReqLike = {
  param: (name: string) => string | undefined;
  json: () => Promise<unknown>;
};

type CtxLike = {
  json: (body: unknown, status?: number) => Response;
};

import type { ModelRouter } from "@saw/model-router";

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

function mapReviewError(c: CtxLike, e: unknown): Response {
  if (e instanceof ReviewError) {
    return c.json({ error: e.message }, e.status);
  }
  if (e instanceof NotFoundError) {
    return c.json({ error: e.message }, 404);
  }
  return c.json({ error: "internal error" }, 500);
}

export function createReviewRoute(
  registry: WorkspaceRegistry,
  modelRouter: ModelRouter
) {
  const route = new Hono();

  route.post("/:id/review", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = reviewCodeRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }

    try {
      const result = await reviewCode(registry, modelRouter, id, parsed.data);
      reviewCodeResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapReviewError(c, e);
    }
  });

  route.post("/:id/review/tests/generate", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = generateTestsRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }

    try {
      const result = await generateTests(registry, modelRouter, id, parsed.data);
      generateTestsResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapReviewError(c, e);
    }
  });

  route.post("/:id/review/tests/run", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = runTestsRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }

    try {
      const result = await runTests(registry, id, parsed.data);
      runTestsResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapReviewError(c, e);
    }
  });

  route.post("/:id/review/fix-loop", async (c) => {
    const id = parseId(c);
    if (id === null) {
      return badRequest(c, "invalid workspace id");
    }

    const parsed = fixLoopRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest(c, "invalid request body");
    }

    try {
      const result = await fixLoop(registry, modelRouter, id, parsed.data);
      fixLoopResponseSchema.parse(result);
      return c.json(result, 200);
    } catch (e) {
      return mapReviewError(c, e);
    }
  });

  return route;
}
