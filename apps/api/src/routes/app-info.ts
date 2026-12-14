import { Hono } from "hono";
import { appInfoResponseSchema, APP_INFO } from "@saw/contracts";

export type RuntimeInfo = { host: string; port: number; dataDir: string };

export function createAppInfoRoute(getRuntimeInfo: () => RuntimeInfo): Hono {
  const route = new Hono();
  route.get("/", (c) => {
    return c.json(appInfoResponseSchema.parse({ ...APP_INFO, ...getRuntimeInfo() }), 200);
  });
  return route;
}

export const appInfoRoute = createAppInfoRoute(() => ({
  host: "127.0.0.1",
  port: 0,
  dataDir: "",
}));
