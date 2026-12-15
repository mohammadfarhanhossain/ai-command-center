import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { loadConfig } from "@saw/config";
import { createAgent } from "@saw/agent-core";
import { createRouter } from "@saw/model-router";
import { createBrowser } from "@saw/browser-engine";
import { authMiddleware } from "./middleware/auth.js";
import { corsMiddleware } from "./middleware/cors.js";
import { createAuditMiddleware } from "./middleware/audit.js";
import { registerRoutes } from "./routes/index.js";
import { WorkspaceRegistry } from "./services/workspace-registry.js";
import { AuditLogService } from "./services/audit.js";

export function createApp() {
  const config = loadConfig();
  const app = new Hono();
  const registry = new WorkspaceRegistry(config.dataDir);
  const auditLog = new AuditLogService(config.dataDir);
  const runtimeInfo = { host: config.host, port: config.port, dataDir: config.dataDir };
  const agent = createAgent("default");
  const modelRouter = createRouter({});
  const browserEngine = createBrowser(true);

  app.use("/*", corsMiddleware);
  app.use("/*", secureHeaders());
  app.use(
    "/api/v1/*",
    bodyLimit({
      maxSize: 64 * 1024,
      onError: (c) => c.json({ error: "request body too large" }, 413),
    }),
  );
  app.use("/api/v1/*", authMiddleware);
  app.use("/api/v1/*", createAuditMiddleware(auditLog));

  registerRoutes(app, registry, auditLog, modelRouter, () => runtimeInfo);

  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "internal error" }, 500);
  });

  return { app, registry, auditLog, config, runtimeInfo, agent, modelRouter, browserEngine };
}

if (import.meta.main) {
  const { app, config, runtimeInfo } = createApp();
  const server = serve({
    fetch: app.fetch,
    hostname: config.host,
    port: config.port,
  });

  server.on("listening", () => {
    const address = server.address();
    const port = typeof address === "object" && address !== null ? address.port : 0;
    runtimeInfo.port = port;
    console.log(`SAW_PORT=${port}`);
  });
}
