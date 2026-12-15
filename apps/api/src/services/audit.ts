import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { AuditLogEntry, AuditLogQuery } from "@saw/contracts";

const MAX_ENTRIES = 10000;

export class AuditLogService {
  private readonly db: Database.Database;
  private readonly insertStmt: Database.Statement<
    {
      id: string;
      timestamp: string;
      workspaceId: string | null;
      action: string;
      target: string | null;
      status: string;
      details: string | null;
      ip: string | null;
    },
    Database.RunResult
  >;

  constructor(private readonly dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    const dbPath = join(dataDir, "registry.sqlite");
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        workspace_id TEXT,
        action TEXT NOT NULL,
        target TEXT,
        status TEXT NOT NULL,
        details TEXT,
        ip TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_audit_logs_workspace ON audit_logs(workspace_id)"
    );
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action)"
    );
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp)"
    );

    this.insertStmt = this.db.prepare(
      "INSERT INTO audit_logs (id, timestamp, workspace_id, action, target, status, details, ip) VALUES (@id, @timestamp, @workspaceId, @action, @target, @status, @details, @ip)"
    );
  }

  close(): void {
    if (this.db.open) {
      this.db.close();
    }
  }

  write(entry: {
    workspaceId: string | null;
    action: string;
    target?: string | undefined;
    status: "success" | "failure" | "denied";
    details?: string | undefined;
    ip?: string | undefined;
  }): void {
    const id = randomUUID();
    const timestamp = new Date().toISOString();
    this.insertStmt.run({
      id,
      timestamp,
      workspaceId: entry.workspaceId,
      action: entry.action,
      target: entry.target ?? null,
      status: entry.status,
      details: entry.details ?? null,
      ip: entry.ip ?? null,
    });

    // Prune old entries to keep the table bounded.
    try {
      const count = this.db
        .prepare("SELECT COUNT(*) AS c FROM audit_logs")
        .get() as { c: number };
      if (count.c > MAX_ENTRIES) {
        this.db.exec(
          `DELETE FROM audit_logs WHERE id IN (SELECT id FROM audit_logs ORDER BY created_at ASC LIMIT ${count.c - MAX_ENTRIES})`
        );
      }
    } catch {
      // Pruning is best-effort; never fail a write because of it.
    }
  }

  query(
    q: AuditLogQuery
  ): { entries: AuditLogEntry[]; total: number; limit: number; offset: number } {
    const conditions: string[] = [];
    const countParams: Record<string, unknown> = {};

    if (q.workspaceId) {
      conditions.push("workspace_id = @workspaceId");
      countParams.workspaceId = q.workspaceId;
    }
    if (q.action) {
      conditions.push("action = @action");
      countParams.action = q.action;
    }
    if (q.status) {
      conditions.push("status = @status");
      countParams.status = q.status;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS c FROM audit_logs ${whereClause}`)
      .get(countParams) as { c: number };
    const total = countRow.c;

    const limit = Math.min(Math.max(q.limit, 1), 1000);
    const offset = Math.max(q.offset, 0);
    const dataParams = { ...countParams, limit, offset };

    const rows = this.db
      .prepare(
        `SELECT id, timestamp, workspace_id AS workspaceId, action, target, status, details, ip FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT @limit OFFSET @offset`
      )
      .all(dataParams) as AuditLogEntry[];

    return { entries: rows, total, limit, offset };
  }
}
