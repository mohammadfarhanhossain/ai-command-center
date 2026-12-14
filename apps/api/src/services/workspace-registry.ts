import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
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
};

export class WorkspaceRegistry {
  private readonly registryPath: string;
  private readonly workspacesRoot: string;
  private workspaces: Map<string, WorkspaceRecord>;

  constructor(private readonly dataDir: string) {
    this.registryPath = join(dataDir, "registry.json");
    this.workspacesRoot = join(dataDir, "workspaces");
    this.workspaces = new Map();
    this.load();
  }

  private load(): void {
    if (!existsSync(this.registryPath)) {
      return;
    }
    let raw: string;
    try {
      raw = readFileSync(this.registryPath, "utf8");
    } catch {
      // Fail closed: never start empty and overwrite an unreadable registry.
      throw new Error(`Unable to read registry: ${this.registryPath}`);
    }
    if (raw.trim() === "") {
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Unable to parse registry: ${this.registryPath}`);
    }
    if (!Array.isArray(parsed)) {
      throw new Error("Registry must contain a JSON array");
    }
    for (const entry of parsed) {
      const record = workspaceSchema.parse(entry);
      this.workspaces.set(record.id, record);
    }
  }

  private save(): void {
    mkdirSync(this.dataDir, { recursive: true });
    // Keep the previous registry as .bak before replacing it.
    if (existsSync(this.registryPath)) {
      try {
        copyFileSync(this.registryPath, this.registryPath + ".bak");
      } catch {
        // Backup is best-effort; atomic rename below is the primary safeguard.
      }
    }
    const tmp = `${this.registryPath}.tmp-${randomUUID()}`;
    writeFileSync(tmp, JSON.stringify([...this.workspaces.values()], null, 2), "utf8");
    renameSync(tmp, this.registryPath);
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

  registerExternal(input: RegisterExternalWorkspace): Workspace {
    let rootPath: string;
    try {
      rootPath = assertExistingDirectory(input.rootPath);
    } catch {
      // Do not echo absolute paths back to the caller.
      throw new ValidationError("Invalid rootPath: directory must exist and be a real directory");
    }
    const resolvedRoot = resolve(rootPath);
    // Windows filesystems are case-insensitive: compare case-folded.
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
    };
    this.workspaces.set(record.id, record);
    this.save();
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
    };
    this.workspaces.set(record.id, record);
    this.save();
    return record;
  }

  unregister(id: string): Workspace {
    const record = this.get(id);
    this.workspaces.delete(id);
    this.save();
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
