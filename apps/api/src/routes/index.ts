import { Hono } from "hono";
import { WorkspaceRegistry } from "../services/workspace-registry.js";
import { AuditLogService } from "../services/audit.js";
import { healthRoute } from "./health.js";
import { createAppInfoRoute, type RuntimeInfo } from "./app-info.js";
import { createWorkspacesRoute } from "./workspaces.js";
import { createBrowseRoute } from "./browse.js";
import { createFilesRoute } from "./files.js";
import { createTerminalRoute } from "./terminal.js";
import type { ModelRouter } from "@saw/model-router";
import { createGitRoute } from "./git.js";
import { createReviewRoute } from "./review.js";
import { createGlobalAuditRoute, createWorkspaceAuditRoute } from "./audit.js";

export function registerRoutes(
  app: Hono,
  registry: WorkspaceRegistry,
  auditLog: AuditLogService,
  modelRouter: ModelRouter,
  getRuntimeInfo: () => RuntimeInfo = () => ({ host: "127.0.0.1", port: 0, dataDir: "" }),
): void {
  app.route("/api/v1/health", healthRoute);
  app.route("/api/v1/app/info", createAppInfoRoute(getRuntimeInfo));
  app.route("/api/v1/workspaces", createWorkspacesRoute(registry));
  app.route("/api/v1/workspaces", createBrowseRoute(registry));
  app.route("/api/v1/workspaces", createFilesRoute(registry));
  app.route("/api/v1/workspaces", createTerminalRoute(registry));
  app.route("/api/v1/workspaces", createGitRoute(registry));
  app.route("/api/v1/workspaces", createReviewRoute(registry, modelRouter));
  app.route("/api/v1/workspaces", createWorkspaceAuditRoute(registry, auditLog));
  app.route("/api/v1", createGlobalAuditRoute(auditLog));
}
