import { Hono } from "hono";
import { WorkspaceRegistry } from "../services/workspace-registry";
import { healthRoute } from "./health";
import { createAppInfoRoute, type RuntimeInfo } from "./app-info";
import { createWorkspacesRoute } from "./workspaces";
import { createBrowseRoute } from "./browse";
import { createFilesRoute } from "./files";

export function registerRoutes(
  app: Hono,
  registry: WorkspaceRegistry,
  getRuntimeInfo: () => RuntimeInfo = () => ({ host: "127.0.0.1", port: 0, dataDir: "" }),
): void {
  app.route("/api/v1/health", healthRoute);
  app.route("/api/v1/app/info", createAppInfoRoute(getRuntimeInfo));
  app.route("/api/v1/workspaces", createWorkspacesRoute(registry));
  app.route("/api/v1/workspaces", createBrowseRoute(registry));
  app.route("/api/v1/workspaces", createFilesRoute(registry));
}
