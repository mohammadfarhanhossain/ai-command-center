import { Hono } from "hono";
import { healthResponseSchema } from "@saw/contracts";

export const healthRoute = new Hono();

healthRoute.get("/", (c) => {
  const response = {
    status: "ok",
    service: "saw-api",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
  };
  return c.json(healthResponseSchema.parse(response), 200);
});
