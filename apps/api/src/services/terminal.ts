import { exec } from "child_process";
import { join, resolve } from "node:path";
import { assertInsideRoot } from "@saw/shared";
import { WorkspaceRegistry, NotFoundError } from "./workspace-registry.js";
import type { ExecuteCommandRequest } from "@saw/contracts";

const DEFAULT_TIMEOUT_MS = 30000;
const MAX_TIMEOUT_MS = 300000;
const MAX_BUFFER_MB = 50;

export class TerminalError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "TerminalError";
  }
}

export function resolveWorkspaceCwd(
  rootPath: string,
  relativeCwd?: string
): { resolved: string; error: string | null } {
  const target = relativeCwd ? resolve(rootPath, relativeCwd) : rootPath;
  let resolved: string;
  try {
    resolved = assertInsideRoot(target, rootPath);
  } catch {
    return { resolved: "", error: "working directory is outside workspace root" };
  }
  return { resolved, error: null };
}

export async function executeCommand(
  registry: WorkspaceRegistry,
  id: string,
  request: ExecuteCommandRequest
): Promise<{
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  command: string;
}> {
  let record;
  try {
    record = registry.get(id);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new TerminalError(404, `Workspace not found: ${id}`);
    }
    throw new TerminalError(500, "internal error");
  }

  if (!registry.isWriteEnabled(id)) {
    throw new TerminalError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved: cwd, error } = resolveWorkspaceCwd(record.rootPath, request.cwd);
  if (error) {
    throw new TerminalError(400, error);
  }

  const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return new Promise((resolvePromise) => {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
    }, timeoutMs);

    exec(
      request.command,
      { cwd, timeout: timeoutMs, maxBuffer: MAX_BUFFER_MB * 1024 * 1024, encoding: "utf8" },
      (error, stdout, stderr) => {
        clearTimeout(timer);
        const exitCode = error?.code ?? 0;
        const ok = error === null && !timedOut;
        resolvePromise({
          ok,
          exitCode,
          stdout: stdout ?? "",
          stderr: stderr ?? "",
          timedOut,
          command: request.command,
        });
      }
    );
  });
}
