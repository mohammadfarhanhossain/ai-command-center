import { exec } from "child_process";
import { join, resolve } from "node:path";
import { assertInsideRoot } from "@saw/shared";
import { WorkspaceRegistry, NotFoundError } from "./workspace-registry.js";
import type {
  GitStatusRequest,
  GitDiffRequest,
  GitCommitRequest,
  GitBranchRequest,
  GitWorktreeRequest,
} from "@saw/contracts";

const DEFAULT_TIMEOUT_MS = 60000;
const MAX_TIMEOUT_MS = 300000;
const MAX_BUFFER_MB = 10;

export class GitError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "GitError";
  }
}

function resolveWorkspaceCwd(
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

function shellQuote(arg: string): string {
  return `"${arg.replace(/"/g, '""')}"`;
}

function runGit(
  cwd: string,
  args: string[],
  timeoutMs: number
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  const command = `git ${args.map(shellQuote).join(" ")}`;
  return new Promise((resolve) => {
    exec(
      command,
      { cwd, timeout: timeoutMs, maxBuffer: MAX_BUFFER_MB * 1024 * 1024, encoding: "utf8" },
      (error, stdout, stderr) => {
        resolve({
          stdout: stdout ?? "",
          stderr: stderr ?? "",
          code: error?.code ?? 0,
        });
      }
    );
  });
}

async function requireGitRepo(cwd: string): Promise<void> {
  const result = await runGit(cwd, ["rev-parse", "--is-inside-work-tree"], DEFAULT_TIMEOUT_MS);
  if (result.code !== 0 || result.stdout.trim() !== "true") {
    throw new GitError(400, "Not a git repository");
  }
}

export async function gitStatus(
  registry: WorkspaceRegistry,
  id: string,
  request: GitStatusRequest
): Promise<{
  ok: boolean;
  branch: string | null;
  ahead: number;
  behind: number;
  staged: string[];
  unstaged: string[];
  untracked: string[];
  conflicted: string[];
  isGitRepo: boolean;
}> {
  let record;
  try {
    record = registry.get(id);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new GitError(404, `Workspace not found: ${id}`);
    }
    throw new GitError(500, "internal error");
  }

  if (!registry.isWriteEnabled(id)) {
    throw new GitError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved: cwd, error } = resolveWorkspaceCwd(record.rootPath, request.cwd);
  if (error) {
    throw new GitError(400, error);
  }

  const isRepo = await runGit(cwd, ["rev-parse", "--is-inside-work-tree"], DEFAULT_TIMEOUT_MS);
  if (isRepo.code !== 0 || isRepo.stdout.trim() !== "true") {
    return {
      ok: true,
      branch: null,
      ahead: 0,
      behind: 0,
      staged: [],
      unstaged: [],
      untracked: [],
      conflicted: [],
      isGitRepo: false,
    };
  }

  const [branchResult, statusResult] = await Promise.all([
    runGit(cwd, ["rev-parse", "--abbrev-ref", "HEAD"], DEFAULT_TIMEOUT_MS),
    runGit(cwd, ["status", "--porcelain", "--branch"], DEFAULT_TIMEOUT_MS),
  ]);

  const branch = branchResult.code === 0 ? branchResult.stdout.trim() : null;

  let ahead = 0;
  let behind = 0;
  const branchMatch = statusResult.stdout.match(/## .*?\[ahead (\d+)\]/);
  if (branchMatch) ahead = parseInt(branchMatch[1]!, 10);
  const behindMatch = statusResult.stdout.match(/## .*?\[behind (\d+)\]/);
  if (behindMatch) behind = parseInt(behindMatch[1]!, 10);

  const staged: string[] = [];
  const unstaged: string[] = [];
  const untracked: string[] = [];
  const conflicted: string[] = [];

  for (const line of statusResult.stdout.split("\n")) {
    if (!line) continue;
    const xy = line.slice(0, 2);
    const path = line.slice(3).trim();
    if (xy === "##") continue;
    if (xy.includes("?")) {
      untracked.push(path);
    } else {
      if (xy[0] !== " " && xy[0] !== "?") staged.push(path);
      if (xy[1] !== " " && xy[1] !== "?") unstaged.push(path);
      if (xy === "AA" || xy === "AU" || xy === "UD" || xy === "DU") conflicted.push(path);
    }
  }

  return {
    ok: true,
    branch,
    ahead,
    behind,
    staged,
    unstaged,
    untracked,
    conflicted,
    isGitRepo: true,
  };
}

export async function gitDiff(
  registry: WorkspaceRegistry,
  id: string,
  request: GitDiffRequest
): Promise<{ ok: boolean; diff: string; hasChanges: boolean }> {
  let record;
  try {
    record = registry.get(id);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new GitError(404, `Workspace not found: ${id}`);
    }
    throw new GitError(500, "internal error");
  }

  if (!registry.isWriteEnabled(id)) {
    throw new GitError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved: cwd, error } = resolveWorkspaceCwd(record.rootPath, request.cwd);
  if (error) {
    throw new GitError(400, error);
  }

  await requireGitRepo(cwd);

  const args = request.cached ? ["diff", "--cached"] : ["diff"];
  const result = await runGit(cwd, args, DEFAULT_TIMEOUT_MS);

  return {
    ok: result.code === 0,
    diff: result.stdout,
    hasChanges: result.stdout.length > 0,
  };
}

export async function gitCommit(
  registry: WorkspaceRegistry,
  id: string,
  request: GitCommitRequest
): Promise<{ ok: boolean; commitHash: string | null; message: string }> {
  let record;
  try {
    record = registry.get(id);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new GitError(404, `Workspace not found: ${id}`);
    }
    throw new GitError(500, "internal error");
  }

  if (!registry.isWriteEnabled(id)) {
    throw new GitError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved: cwd, error } = resolveWorkspaceCwd(record.rootPath, request.cwd);
  if (error) {
    throw new GitError(400, error);
  }

  await requireGitRepo(cwd);

  if (request.addAll) {
    const addResult = await runGit(cwd, ["add", "-A"], DEFAULT_TIMEOUT_MS);
    if (addResult.code !== 0) {
      throw new GitError(400, `git add failed: ${addResult.stderr.trim()}`);
    }
  }

  const commitResult = await runGit(
    cwd,
    ["commit", "-m", request.message],
    DEFAULT_TIMEOUT_MS
  );

  let commitHash: string | null = null;
  if (commitResult.code === 0) {
    const hashResult = await runGit(cwd, ["rev-parse", "HEAD"], DEFAULT_TIMEOUT_MS);
    if (hashResult.code === 0) {
      commitHash = hashResult.stdout.trim();
    }
  }

  return {
    ok: commitResult.code === 0,
    commitHash,
    message: request.message,
  };
}

export async function gitBranch(
  registry: WorkspaceRegistry,
  id: string,
  request: GitBranchRequest
): Promise<{ ok: boolean; branch: string; created: boolean }> {
  let record;
  try {
    record = registry.get(id);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new GitError(404, `Workspace not found: ${id}`);
    }
    throw new GitError(500, "internal error");
  }

  if (!registry.isWriteEnabled(id)) {
    throw new GitError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved: cwd, error } = resolveWorkspaceCwd(record.rootPath, request.cwd);
  if (error) {
    throw new GitError(400, error);
  }

  await requireGitRepo(cwd);

  if (request.create) {
    const result = await runGit(cwd, ["checkout", "-b", request.name], DEFAULT_TIMEOUT_MS);
    if (result.code !== 0) {
      throw new GitError(400, `Failed to create branch: ${result.stderr.trim()}`);
    }
    return { ok: true, branch: request.name, created: true };
  } else {
    const result = await runGit(cwd, ["checkout", request.name], DEFAULT_TIMEOUT_MS);
    if (result.code !== 0) {
      throw new GitError(400, `Failed to switch to branch: ${result.stderr.trim()}`);
    }
    return { ok: true, branch: request.name, created: false };
  }
}

export async function gitWorktree(
  registry: WorkspaceRegistry,
  id: string,
  request: GitWorktreeRequest
): Promise<{ ok: boolean; path: string; branch: string | null }> {
  let record;
  try {
    record = registry.get(id);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new GitError(404, `Workspace not found: ${id}`);
    }
    throw new GitError(500, "internal error");
  }

  if (!registry.isWriteEnabled(id)) {
    throw new GitError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved: cwd, error } = resolveWorkspaceCwd(record.rootPath, request.cwd);
  if (error) {
    throw new GitError(400, error);
  }

  await requireGitRepo(cwd);

  const { resolved: wtPath, error: wtError } = resolveWorkspaceCwd(record.rootPath, request.path);
  if (wtError) {
    throw new GitError(400, wtError);
  }

  const args = request.branch
    ? ["worktree", "add", wtPath, "-b", request.branch]
    : ["worktree", "add", wtPath];

  const result = await runGit(cwd, args, DEFAULT_TIMEOUT_MS);
  if (result.code !== 0) {
    throw new GitError(400, `Failed to create worktree: ${result.stderr.trim()}`);
  }

  return { ok: true, path: wtPath, branch: request.branch ?? null };
}
