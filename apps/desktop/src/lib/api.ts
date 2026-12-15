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
