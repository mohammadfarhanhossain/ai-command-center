import { createMiddleware } from "hono/factory";
import { AuditLogService } from "../services/audit.js";

export function createAuditMiddleware(auditLog: AuditLogService) {
  return createMiddleware(async (c, next) => {
    const startTime = Date.now();
    const path = c.req.path;
    const method = c.req.method;
    const ip = c.req.header("x-forwarded-for") ?? c.req.header("x-real-ip");

    // Extract workspace ID from path (e.g. /api/v1/workspaces/<uuid>/...).
    // c.req.param("id") is unavailable in middleware before route matching.
    const workspaceIdMatch = path.match(/\/workspaces\/([0-9a-fA-F-]{36})/);
    const workspaceId = workspaceIdMatch?.[1] ?? null;

    // Derive a concise action name from method + path.
    const action = `${method.toLowerCase()} ${path.replace(/\/[0-9a-fA-F-]{36}/g, "/:id")}`;

    await next();

    const res = c.res;
    const status = res.status;
    let auditStatus: "success" | "failure" | "denied";
    if (status === 403) {
      auditStatus = "denied";
    } else if (status >= 400) {
      auditStatus = "failure";
    } else {
      auditStatus = "success";
    }

    const durationMs = Date.now() - startTime;

    auditLog.write({
      workspaceId,
      action,
      target: path,
      status: auditStatus,
      details: `${method} ${path} -> ${status} (${durationMs}ms)`,
      ip,
    });
  });
}
