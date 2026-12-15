import Database from "better-sqlite3";
import { existsSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import {
  workspaceSchema,
  registerExternalWorkspaceSchema,
  createManagedWorkspaceSchema,
  type Workspace,
  type RegisterExternalWorkspace,
  type CreateManagedWorkspace,
} from "@saw/contracts";
import { assertExistingDirectory } from "@saw/shared";

export class RegistryError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "RegistryError";
  }
}

export class NotFoundError extends RegistryError {
  constructor(id: string) {
    super(404, `Workspace not found: ${id}`);
  }
}

export class ConflictError extends RegistryError {
  constructor(message: string) {
    super(409, message);
  }
}

export class ValidationError extends RegistryError {
  constructor(message: string) {
    super(400, message);
  }
}

type WorkspaceRecord = {
  id: string;
  name: string;
  type: "managed" | "external";
  rootPath: string;
  createdAt: string;
  updatedAt: string;
  writeEnabled: boolean;
};

type DbInsertParams = Omit<WorkspaceRecord, "writeEnabled"> & { writeEnabled: number };

type DbRow = {
  id: string;
  name: string;
  type: string;
  root_path: string;
  created_at: string;
  updated_at: string;
  write_enabled: number;
};

export class WorkspaceRegistry {
  private readonly db: Database.Database;
  private readonly workspacesRoot: string;
  private workspaces: Map<string, WorkspaceRecord>;
  private readonly insertStmt: Database.Statement<DbInsertParams, Database.RunResult>;
  private readonly enableWriteStmt: Database.Statement<{ id: string }, Database.RunResult>;
  private readonly disableWriteStmt: Database.Statement<{ id: string }, Database.RunResult>;

  constructor(private readonly dataDir: string) {
    this.workspacesRoot = join(dataDir, "workspaces");
    this.workspaces = new Map();
    this.db = this.openDatabase(dataDir);
    this.insertStmt = this.db.prepare<DbInsertParams, Database.RunResult>(
      "INSERT INTO workspaces (id, name, type, root_path, created_at, updated_at, write_enabled) VALUES (@id, @name, @type, @rootPath, @createdAt, @updatedAt, @writeEnabled)"
    );
    this.enableWriteStmt = this.db.prepare<{ id: string }, Database.RunResult>(
      "UPDATE workspaces SET write_enabled = 1 WHERE id = @id"
    );
    this.disableWriteStmt = this.db.prepare<{ id: string }, Database.RunResult>(
      "UPDATE workspaces SET write_enabled = 0 WHERE id = @id"
    );
    this.load();
  }

  close(): void {
    if (this.db.open) {
      this.db.close();
    }
  }

  private openDatabase(dataDir: string): Database.Database {
    mkdirSync(dataDir, { recursive: true });
    const dbPath = join(dataDir, "registry.sqlite");
    const db = new Database(dbPath);
    try {
    db.pragma("journal_mode = WAL");
    db.exec(`
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        root_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        write_enabled INTEGER NOT NULL DEFAULT 0
      )
    `);
    // Migration: add write_enabled column if it doesn't exist (existing Phase 2/3 databases).
    try {
      const columns = db
        .prepare("PRAGMA table_info(workspaces)")
        .all() as Array<{ name: string }>;
      const hasWriteEnabled = columns.some((c) => c.name === "write_enabled");
      if (!hasWriteEnabled) {
        db.exec("ALTER TABLE workspaces ADD COLUMN write_enabled INTEGER NOT NULL DEFAULT 0");
      }
    } catch {
      // Column check failed; table is fresh, write_enabled already exists from CREATE TABLE.
    }
    } catch (e) {
      // Corrupt/unreadable database: fail closed without leaking the handle
      // (an open handle would lock the file, e.g. blocking test cleanup).
      try {
        db.close();
      } catch {
        // Handle may already be closed/unopened.
      }
      throw e;
    }
    return db;
  }

  private load(): void {
    const rows = this.db
      .prepare(
        "SELECT id, name, type, root_path, created_at, updated_at, write_enabled FROM workspaces"
      )
      .all() as DbRow[];
    for (const row of rows) {
      const base = workspaceSchema.parse({
        id: row.id,
        name: row.name,
        type: row.type,
        rootPath: row.root_path,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
      const record: WorkspaceRecord = {
        ...base,
        writeEnabled: row.write_enabled === 1,
      };
      this.workspaces.set(record.id, record);
    }
  }

  private now(): string {
    return new Date().toISOString();
  }

  list(): Workspace[] {
    return [...this.workspaces.values()];
  }

  get(id: string): Workspace {
    const record = this.workspaces.get(id);
    if (!record) {
      throw new NotFoundError(id);
    }
    return record;
  }

  isWriteEnabled(id: string): boolean {
    const record = this.workspaces.get(id);
    return record?.writeEnabled ?? false;
  }

  enableWrite(id: string): void {
    this.get(id); // throws NotFoundError if missing
    this.enableWriteStmt.run({ id });
    const record = this.workspaces.get(id);
    if (record) {
      record.writeEnabled = true;
    }
  }

  disableWrite(id: string): void {
    this.get(id); // throws NotFoundError if missing
    this.disableWriteStmt.run({ id });
    const record = this.workspaces.get(id);
    if (record) {
      record.writeEnabled = false;
    }
  }

  registerExternal(input: RegisterExternalWorkspace): Workspace {
    let rootPath: string;
    try {
      rootPath = assertExistingDirectory(input.rootPath);
    } catch {
      throw new ValidationError("Invalid rootPath: directory must exist and be a real directory");
    }
    const resolvedRoot = resolve(rootPath);
    const duplicate = [...this.workspaces.values()].find(
      (record) => resolve(record.rootPath).toLowerCase() === resolvedRoot.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictError(`Workspace already registered: ${duplicate.name}`);
    }
    const record: WorkspaceRecord = {
      id: randomUUID(),
      name: input.name,
      type: "external",
      rootPath,
      createdAt: this.now(),
      updatedAt: this.now(),
      writeEnabled: false,
    };
    const tx = this.db.transaction((rec: DbInsertParams) => {
      this.insertStmt.run(rec);
    });
    tx({ ...record, writeEnabled: 0 });
    this.workspaces.set(record.id, record);
    return record;
  }

  createManaged(input: CreateManagedWorkspace): Workspace {
    this.validateManagedName(input.name);
    const base = slugify(input.name);
    let rootPath = join(this.workspacesRoot, base);
    let counter = 1;
    while (existsSync(rootPath)) {
      rootPath = join(this.workspacesRoot, `${base}-${counter}`);
      counter += 1;
    }
    mkdirSync(rootPath, { recursive: true });
    const record: WorkspaceRecord = {
      id: randomUUID(),
      name: input.name,
      type: "managed",
      rootPath,
      createdAt: this.now(),
      updatedAt: this.now(),
      writeEnabled: false,
    };
    const tx = this.db.transaction((rec: DbInsertParams) => {
      this.insertStmt.run(rec);
    });
    tx({ ...record, writeEnabled: 0 });
    this.workspaces.set(record.id, record);
    return record;
  }

  unregister(id: string): Workspace {
    const record = this.get(id);
    const deleteStmt = this.db.prepare<{ id: string }, Database.RunResult>(
      "DELETE FROM workspaces WHERE id = @id"
    );
    const tx = this.db.transaction(() => {
      deleteStmt.run({ id });
    });
    tx();
    this.workspaces.delete(id);
    return record;
  }

  private validateManagedName(name: string): void {
    if (name.includes("\0")) {
      throw new ValidationError("Workspace name must not contain NUL bytes");
    }
    if (name.includes("/") || name.includes("\\")) {
      throw new ValidationError("Workspace name must not contain path separators");
    }
    const trimmed = name.trim();
    if (trimmed === "" || trimmed === "." || trimmed === "..") {
      throw new ValidationError("Invalid workspace name");
    }
  }
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "workspace"
  );
}
