import { type HealthResponse, type AppInfoResponse, type Workspace as ContractsWorkspace } from "@saw/contracts";

// Runtime injection (preferred): the desktop shell sets
// window.__SAW_TOKEN__ / window.__SAW_API_URL__ at launch with a fresh
// per-launch token, so no secret is baked into the bundle.
// VITE_SAW_API_URL / VITE_SAW_API_TOKEN are dev-only fallbacks (never set
// them for shipped builds — import.meta.env values ship in the bundle).
declare global {
  interface Window {
    __SAW_TOKEN__?: string;
    __SAW_API_URL__?: string;
  }
}

function baseUrl(): string {
  return (
    window.__SAW_API_URL__ ??
    (import.meta.env.VITE_SAW_API_URL as string | undefined) ??
    ""
  );
}

function runtimeToken(): string {
  return (
    window.__SAW_TOKEN__ ??
    (import.meta.env.VITE_SAW_API_TOKEN as string | undefined) ??
    ""
  );
}

function headers(): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${runtimeToken()}`,
  };
}

export interface Workspace {
  id: string;
  name: string;
  type: "managed" | "external";
  rootPath: string;
  createdAt: string;
  updatedAt: string;
  writeEnabled?: boolean;
}

export type { HealthResponse, AppInfoResponse };

export async function getHealth(): Promise<HealthResponse> {
  const res = await fetch(`${baseUrl()}/api/v1/health`, { headers: headers() });
  if (!res.ok) {
    throw new Error(`Health check failed: ${res.status}`);
  }
  return (await res.json()) as HealthResponse;
}

export async function getAppInfo(): Promise<AppInfoResponse> {
  const res = await fetch(`${baseUrl()}/api/v1/app/info`, { headers: headers() });
  if (!res.ok) {
    throw new Error(`App info failed: ${res.status}`);
  }
  return (await res.json()) as AppInfoResponse;
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const res = await fetch(`${baseUrl()}/api/v1/workspaces`, { headers: headers() });
  if (!res.ok) {
    throw new Error(`List workspaces failed: ${res.status}`);
  }
  const data = await res.json();
  return data.workspaces as Workspace[];
}

export async function registerExternalWorkspace(body: {
  name: string;
  rootPath: string;
}): Promise<Workspace> {
  const res = await fetch(`${baseUrl()}/api/v1/workspaces`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Register failed: ${res.status}`);
  }
  return (await res.json()) as Workspace;
}

export async function createManagedWorkspace(body: { name: string }): Promise<Workspace> {
  const res = await fetch(`${baseUrl()}/api/v1/workspaces/managed`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Create managed failed: ${res.status}`);
  }
  return (await res.json()) as Workspace;
}

export async function unregisterWorkspace(id: string): Promise<void> {
  const res = await fetch(`${baseUrl()}/api/v1/workspaces/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: headers(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Unregister failed: ${res.status}`);
  }
}

export async function browseWorkspace(workspaceId: string, path: string): Promise<{
  workspaceId: string;
  path: string;
  entries: Array<{ name: string; type: "file" | "directory"; size?: number }>;
}> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(workspaceId)}/browse?path=${encodeURIComponent(path)}`,
    { headers: headers() }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Browse failed: ${res.status}`);
  }
  return (await res.json()) as {
    workspaceId: string;
    path: string;
    entries: Array<{ name: string; type: "file" | "directory"; size?: number }>;
  };
}

export async function enableWrite(id: string): Promise<void> {
  const res = await fetch(`${baseUrl()}/api/v1/workspaces/${encodeURIComponent(id)}/write/enable`, {
    method: "POST",
    headers: headers(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Enable write failed: ${res.status}`);
  }
}

export async function disableWrite(id: string): Promise<void> {
  const res = await fetch(`${baseUrl()}/api/v1/workspaces/${encodeURIComponent(id)}/write/disable`, {
    method: "POST",
    headers: headers(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Disable write failed: ${res.status}`);
  }
}

export async function writeFile(body: {
  workspaceId: string;
  path: string;
  content: string;
}): Promise<{ ok: boolean; path: string; size: number }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/file`,
    {
      method: "PUT",
      headers: headers(),
      body: JSON.stringify({ path: body.path, content: body.content }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Write file failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; path: string; size: number };
}

export async function deleteWorkspaceFile(body: {
  workspaceId: string;
  path: string;
}): Promise<{ ok: boolean; path: string }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/file`,
    {
      method: "DELETE",
      headers: headers(),
      body: JSON.stringify({ path: body.path }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Delete file failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; path: string };
}

export async function createWorkspaceDirectory(body: {
  workspaceId: string;
  path: string;
}): Promise<{ ok: boolean; path: string }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/directory`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ path: body.path }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Create directory failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; path: string };
}

export async function deleteWorkspaceDirectory(body: {
  workspaceId: string;
  path: string;
}): Promise<{ ok: boolean; path: string }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/directory`,
    {
      method: "DELETE",
      headers: headers(),
      body: JSON.stringify({ path: body.path }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Delete directory failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; path: string };
}

export function apiBase(): string {
  return baseUrl();
}

export async function executeCommand(body: {
  workspaceId: string;
  command: string;
  cwd?: string;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  command: string;
}> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/execute`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        command: body.command,
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
        ...(body.timeoutMs !== undefined ? { timeoutMs: body.timeoutMs } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Execute command failed: ${res.status}`);
  }
  return (await res.json()) as {
    ok: boolean;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    timedOut: boolean;
    command: string;
  };
}

export async function gitStatus(body: {
  workspaceId: string;
  cwd?: string;
}): Promise<{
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
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/git/status?cwd=${encodeURIComponent(body.cwd ?? "")}`,
    { headers: headers() }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Git status failed: ${res.status}`);
  }
  return (await res.json()) as {
    ok: boolean;
    branch: string | null;
    ahead: number;
    behind: number;
    staged: string[];
    unstaged: string[];
    untracked: string[];
    conflicted: string[];
    isGitRepo: boolean;
  };
}

export async function gitDiff(body: {
  workspaceId: string;
  cwd?: string;
  cached?: boolean;
}): Promise<{ ok: boolean; diff: string; hasChanges: boolean }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/git/diff?cwd=${encodeURIComponent(body.cwd ?? "")}&cached=${body.cached === true}`,
    { headers: headers() }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Git diff failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; diff: string; hasChanges: boolean };
}

export async function gitCommit(body: {
  workspaceId: string;
  message: string;
  cwd?: string;
  addAll?: boolean;
}): Promise<{ ok: boolean; commitHash: string | null; message: string }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/git/commit`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        message: body.message,
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
        ...(body.addAll !== undefined ? { addAll: body.addAll } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Git commit failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; commitHash: string | null; message: string };
}

export async function gitBranch(body: {
  workspaceId: string;
  name: string;
  cwd?: string;
  create?: boolean;
}): Promise<{ ok: boolean; branch: string; created: boolean }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/git/branch`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        name: body.name,
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
        ...(body.create !== undefined ? { create: body.create } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Git branch failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; branch: string; created: boolean };
}

export async function gitWorktree(body: {
  workspaceId: string;
  path: string;
  branch?: string;
  cwd?: string;
}): Promise<{ ok: boolean; path: string; branch: string | null }> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/git/worktree`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        path: body.path,
        ...(body.branch !== undefined ? { branch: body.branch } : {}),
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Git worktree failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; path: string; branch: string | null };
}

export async function reviewCode(body: {
  workspaceId: string;
  path: string;
  cwd?: string;
}): Promise<{
  ok: boolean;
  issues: Array<{
    file: string;
    line: number | null;
    column: number | null;
    severity: "error" | "warning" | "info";
    category: "bug" | "security" | "style" | "performance" | "maintainability";
    message: string;
    suggestion: string | null;
  }>;
  summary: string;
  filesReviewed: number;
}> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/review`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        path: body.path,
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Review code failed: ${res.status}`);
  }
  return (await res.json()) as {
    ok: boolean;
    issues: Array<{
      file: string;
      line: number | null;
      column: number | null;
      severity: "error" | "warning" | "info";
      category: "bug" | "security" | "style" | "performance" | "maintainability";
      message: string;
      suggestion: string | null;
    }>;
    summary: string;
    filesReviewed: number;
  };
}

export async function generateTests(body: {
  workspaceId: string;
  path: string;
  cwd?: string;
  testFramework?: "jest" | "vitest" | "mocha" | "none";
}): Promise<{
  ok: boolean;
  testPath: string;
  testContent: string;
  summary: string;
}> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/review/tests/generate`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        path: body.path,
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
        ...(body.testFramework !== undefined ? { testFramework: body.testFramework } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Generate tests failed: ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; testPath: string; testContent: string; summary: string };
}

export async function runTests(body: {
  workspaceId: string;
  command: string;
  cwd?: string;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  passed: number;
  failed: number;
}> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/review/tests/run`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        command: body.command,
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
        ...(body.timeoutMs !== undefined ? { timeoutMs: body.timeoutMs } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Run tests failed: ${res.status}`);
  }
  return (await res.json()) as {
    ok: boolean;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    timedOut: boolean;
    passed: number;
    failed: number;
  };
}

export async function fixLoop(body: {
  workspaceId: string;
  path: string;
  cwd?: string;
  maxIterations?: number;
}): Promise<{
  ok: boolean;
  iterations: number;
  issuesResolved: number;
  issuesRemaining: number;
  finalSummary: string;
}> {
  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/review/fix-loop`,
    {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        path: body.path,
        ...(body.cwd !== undefined ? { cwd: body.cwd } : {}),
        ...(body.maxIterations !== undefined ? { maxIterations: body.maxIterations } : {}),
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Fix loop failed: ${res.status}`);
  }
  return (await res.json()) as {
    ok: boolean;
    iterations: number;
    issuesResolved: number;
    issuesRemaining: number;
    finalSummary: string;
  };
}

export async function getAuditLogs(body: {
  workspaceId?: string;
  action?: string;
  status?: "success" | "failure" | "denied";
  limit?: number;
  offset?: number;
}): Promise<{
  entries: Array<{
    id: string;
    timestamp: string;
    workspaceId: string | null;
    action: string;
    target: string | null;
    status: "success" | "failure" | "denied";
    details: string | null;
    ip: string | null;
  }>;
  total: number;
  limit: number;
  offset: number;
}> {
  const params = new URLSearchParams();
  if (body.workspaceId !== undefined) params.set("workspaceId", body.workspaceId);
  if (body.action !== undefined) params.set("action", body.action);
  if (body.status !== undefined) params.set("status", body.status);
  if (body.limit !== undefined) params.set("limit", String(body.limit));
  if (body.offset !== undefined) params.set("offset", String(body.offset));

  const res = await fetch(
    `${baseUrl()}/api/v1/audit/logs?${params.toString()}`,
    { headers: headers() }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Get audit logs failed: ${res.status}`);
  }
  return (await res.json()) as {
    entries: Array<{
      id: string;
      timestamp: string;
      workspaceId: string | null;
      action: string;
      target: string | null;
      status: "success" | "failure" | "denied";
      details: string | null;
      ip: string | null;
    }>;
    total: number;
    limit: number;
    offset: number;
  };
}

export async function getWorkspaceAuditLogs(body: {
  workspaceId: string;
  action?: string;
  status?: "success" | "failure" | "denied";
  limit?: number;
  offset?: number;
}): Promise<{
  entries: Array<{
    id: string;
    timestamp: string;
    workspaceId: string | null;
    action: string;
    target: string | null;
    status: "success" | "failure" | "denied";
    details: string | null;
    ip: string | null;
  }>;
  total: number;
  limit: number;
  offset: number;
}> {
  const params = new URLSearchParams();
  if (body.action !== undefined) params.set("action", body.action);
  if (body.status !== undefined) params.set("status", body.status);
  if (body.limit !== undefined) params.set("limit", String(body.limit));
  if (body.offset !== undefined) params.set("offset", String(body.offset));

  const res = await fetch(
    `${baseUrl()}/api/v1/workspaces/${encodeURIComponent(body.workspaceId)}/audit/logs?${params.toString()}`,
    { headers: headers() }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Get workspace audit logs failed: ${res.status}`);
  }
  return (await res.json()) as {
    entries: Array<{
      id: string;
      timestamp: string;
      workspaceId: string | null;
      action: string;
      target: string | null;
      status: "success" | "failure" | "denied";
      details: string | null;
      ip: string | null;
    }>;
    total: number;
    limit: number;
    offset: number;
  };
}
