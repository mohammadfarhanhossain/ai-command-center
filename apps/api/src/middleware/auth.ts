import { createMiddleware } from "hono/factory";
import { timingSafeEqual } from "node:crypto";
import { loadConfig } from "@saw/config";

export const authMiddleware = createMiddleware(async (c, next) => {
  const config = loadConfig();
  const expected = `Bearer ${config.sessionToken}`.trimEnd();
  const auth = (c.req.header("authorization") ?? "").trimEnd();
  let ok = false;
  if (auth.length === expected.length) {
    ok = timingSafeEqual(Buffer.from(auth), Buffer.from(expected));
  }
  if (!ok) {
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
});
