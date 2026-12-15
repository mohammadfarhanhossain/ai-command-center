import { useEffect, useState } from "react";
import {
  type Workspace,
  listWorkspaces,
  registerExternalWorkspace,
  createManagedWorkspace,
  unregisterWorkspace,
  enableWrite,
  disableWrite,
  writeFile,
  deleteWorkspaceFile,
  createWorkspaceDirectory,
  deleteWorkspaceDirectory,
  browseWorkspace,
} from "../lib/api";

type State = "idle" | "loading" | "success" | "error";

type Mode = "list" | "createManaged" | "registerExternal";

type FileEntry = {
  name: string;
  type: "file" | "directory";
  size?: number;
};

export default function Workspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("list");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [rootPath, setRootPath] = useState("");
  const [selectedWs, setSelectedWs] = useState<Workspace | null>(null);
  const [fileMode, setFileMode] = useState<"idle" | "browse" | "edit">("idle");
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [browsePath, setBrowsePath] = useState("");
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [editingPath, setEditingPath] = useState("");
  const [editingContent, setEditingContent] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setState("loading");
      setError(null);
      try {
        const data = await listWorkspaces();
        if (!cancelled) {
          setWorkspaces(data);
          setState("success");
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = async () => {
    setState("loading");
    setError(null);
    try {
      const data = await listWorkspaces();
      setWorkspaces(data);
      setState("success");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  };

  const handleCreateManaged = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await createManagedWorkspace({ name });
      setWorkspaces([...workspaces, created]);
      setName("");
      setMode("list");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  };

  const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

  const handleBrowse = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const selected = await invoke<string | null>("pick_directory");
      if (selected) {
        setRootPath(selected);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRegisterExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await registerExternalWorkspace({ name, rootPath });
      setWorkspaces([...workspaces, created]);
      setName("");
      setRootPath("");
      setMode("list");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  };

  const handleUnregister = async (id: string) => {
    if (!window.confirm("Unregister this workspace? Its files will not be deleted.")) {
      return;
    }
    try {
      await unregisterWorkspace(id);
      setWorkspaces(workspaces.filter((w) => w.id !== id));
      if (selectedWs?.id === id) {
        setSelectedWs(null);
        setFileMode("idle");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleToggleWrite = async (id: string, enable: boolean) => {
    try {
      if (enable) {
        await enableWrite(id);
      } else {
        await disableWrite(id);
      }
      setWorkspaces(workspaces.map((w) => (w.id === id ? { ...w, writeEnabled: enable } : w)));
      if (selectedWs?.id === id) {
        setSelectedWs({ ...selectedWs, writeEnabled: enable });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleSelectWorkspace = (w: Workspace) => {
    setSelectedWs(w);
    setFileMode("idle");
    setEntries([]);
    setBrowsePath("");
    setBrowseError(null);
    setEditingPath("");
    setEditingContent("");
  };

  const handleBrowseFiles = async (path: string) => {
    if (!selectedWs) return;
    setBrowseError(null);
    try {
      const data = await browseWorkspace(selectedWs.id, path);
      setEntries(
        data.entries.map((e) =>
          e.size === undefined
            ? { name: e.name, type: e.type }
            : { name: e.name, type: e.type, size: e.size }
        )
      );
      setBrowsePath(data.path);
      setFileMode("browse");
    } catch (e) {
      setBrowseError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleOpenDirectory = (name: string) => {
    const next = browsePath ? `${browsePath}/${name}` : name;
    handleBrowseFiles(next);
  };

  const handleGoUp = () => {
    if (!browsePath) return;
    const parts = browsePath.split("/");
    parts.pop();
    handleBrowseFiles(parts.join("/"));
  };

  const handleEditFile = (name: string) => {
    const next = browsePath ? `${browsePath}/${name}` : name;
    setEditingPath(next);
    setEditingContent("");
    setFileMode("edit");
  };

  const handleSaveFile = async () => {
    if (!selectedWs || !editingPath) return;
    setSaving(true);
    setError(null);
    try {
      await writeFile({
        workspaceId: selectedWs.id,
        path: editingPath,
        content: editingContent,
      });
      setFileMode("browse");
      setEditingPath("");
      setEditingContent("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFile = async (name: string) => {
    if (!selectedWs) return;
    const path = browsePath ? `${browsePath}/${name}` : name;
    if (!window.confirm(`Delete "${path}"?`)) return;
    setError(null);
    try {
      await deleteWorkspaceFile({ workspaceId: selectedWs.id, path });
      await handleBrowseFiles(browsePath);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleCreateDirectory = async (newDirName: string) => {
    if (!selectedWs) return;
    setError(null);
    try {
      await createWorkspaceDirectory({
        workspaceId: selectedWs.id,
        path: browsePath ? `${browsePath}/${newDirName}` : newDirName,
      });
      await handleBrowseFiles(browsePath);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDeleteDirectory = async (name: string) => {
    if (!selectedWs) return;
    const path = browsePath ? `${browsePath}/${name}` : name;
    if (!window.confirm(`Delete directory "${path}"? It must be empty.`)) return;
    setError(null);
    try {
      await deleteWorkspaceDirectory({ workspaceId: selectedWs.id, path });
      await handleBrowseFiles(browsePath);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const renderForm = () => {
    if (mode === "list") {
      return (
        <div style={{ marginBottom: 16, display: "flex", gap: 8 }}>
          <button onClick={() => setMode("createManaged")} style={{ padding: "6px 12px" }}>
            Create managed
          </button>
          <button onClick={() => setMode("registerExternal")} style={{ padding: "6px 12px" }}>
            Register external
          </button>
        </div>
      );
    }

    const isManaged = mode === "createManaged";
    return (
      <form
        onSubmit={isManaged ? handleCreateManaged : handleRegisterExternal}
        style={{
          marginBottom: 16,
          display: "flex",
          flexDirection: "column",
          gap: 8,
          maxWidth: 480,
        }}
      >
        <label>
          Name
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ padding: 6, width: "100%" }}
          />
        </label>
        {!isManaged && (
          <label>
            Root path
            <input
              required
              value={rootPath}
              onChange={(e) => setRootPath(e.target.value)}
              style={{ padding: 6, width: "100%" }}
              placeholder="e.g. D:/Projects/Invexa"
            />
            {inTauri && (
              <button type="button" onClick={handleBrowse} style={{ marginTop: 6, padding: "6px 12px" }}>
                Browse…
              </button>
            )}
          </label>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button type="submit" disabled={creating} style={{ padding: "6px 12px" }}>
            {creating ? "Working…" : isManaged ? "Create managed" : "Register external"}
          </button>
          <button
            type="button"
            onClick={() => setMode("list")}
            style={{ padding: "6px 12px" }}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  };

  const renderWorkspaceActions = (w: Workspace) => {
    return (
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        <button
          onClick={() => handleSelectWorkspace(w)}
          style={{ padding: "4px 8px", fontSize: 11 }}
        >
          Files
        </button>
        {w.writeEnabled ? (
          <button
            onClick={() => handleToggleWrite(w.id, false)}
            style={{
              color: "#b91c1c",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "4px 8px",
              fontSize: 11,
            }}
          >
            Disable write
          </button>
        ) : (
          <button
            onClick={() => handleToggleWrite(w.id, true)}
            style={{
              background: "#16a34a",
              color: "#fff",
              border: "none",
              cursor: "pointer",
              padding: "4px 8px",
              fontSize: 11,
            }}
          >
            Enable write
          </button>
        )}
        <button
          onClick={() => handleUnregister(w.id)}
          style={{ color: "#b91c1c", background: "none", border: "none", cursor: "pointer", padding: 4 }}
        >
          Unregister
        </button>
      </div>
    );
  };

  const renderFileBrowser = () => {
    if (!selectedWs) return null;

    return (
      <div style={{ marginTop: 24, padding: 16, border: "1px solid #e5e7eb", borderRadius: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <button
            onClick={() => setSelectedWs(null)}
            style={{ padding: "4px 8px", fontSize: 11 }}
          >
            ← Back to workspaces
          </button>
          <span style={{ fontWeight: 600, marginLeft: 8 }}>{selectedWs.name}</span>
          <span style={{ marginLeft: 8, fontSize: 11, color: "#6b7280" }}>
            Write: {selectedWs.writeEnabled ? "enabled" : "disabled"}
          </span>
          {browsePath && (
            <button
              onClick={handleGoUp}
              style={{ marginLeft: "auto", padding: "4px 8px", fontSize: 11 }}
            >
              ↑ Up
            </button>
          )}
        </div>

        {browseError && (
          <div
            style={{
              marginBottom: 8,
              color: "#b91c1c",
              padding: 8,
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: 6,
            }}
          >
            {browseError}
          </div>
        )}

        {!selectedWs.writeEnabled && (
          <div
            style={{
              marginBottom: 8,
              color: "#b91c1c",
              padding: 8,
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: 6,
            }}
          >
            Write permission is disabled. Enable it to edit files.
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
          {selectedWs.writeEnabled && (
            <>
              <input
                type="text"
                placeholder="New directory name"
                onChange={(e) => {
                  // handled by button click below
                }}
              />
              <button
                onClick={() => {
                  const input = document.querySelector(
                    'input[placeholder="New directory name"]'
                  ) as HTMLInputElement | null;
                  if (input && input.value.trim()) {
                    handleCreateDirectory(input.value.trim());
                    input.value = "";
                  }
                }}
                disabled={!selectedWs.writeEnabled}
                style={{ padding: "4px 8px", fontSize: 11 }}
              >
                Create dir
              </button>
            </>
          )}
          {selectedWs.writeEnabled && editingPath ? (
            <button
              onClick={() => setFileMode("browse")}
              style={{ padding: "4px 8px", fontSize: 11 }}
            >
              Cancel edit
            </button>
          ) : null}
        </div>

        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid #e5e7eb" }}>
              <th style={{ padding: 8, fontWeight: 600 }}>Name</th>
              <th style={{ padding: 8, fontWeight: 600, width: 80 }}>Type</th>
              <th style={{ padding: 8, fontWeight: 600, width: 80 }}>Size</th>
              <th style={{ padding: 8, fontWeight: 600 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.name} style={{ borderBottom: "1px solid #e5e7eb" }}>
                <td style={{ padding: 8 }}>
                  {e.type === "directory" ? (
                    <button
                      onClick={() => handleOpenDirectory(e.name)}
                      style={{ color: "#2563eb", background: "none", border: "none", cursor: "pointer" }}
                    >
                      {e.name}/
                    </button>
                  ) : (
                    <span>{e.name}</span>
                  )}
                </td>
                <td style={{ padding: 8 }}>{e.type}</td>
                <td style={{ padding: 8 }}>{e.size ?? "-"}</td>
                <td style={{ padding: 8 }}>
                  {selectedWs.writeEnabled && e.type === "file" ? (
                    <button
                      onClick={() => handleEditFile(e.name)}
                      style={{ padding: "2px 6px", fontSize: 11 }}
                    >
                      Edit
                    </button>
                  ) : null}
                  {selectedWs.writeEnabled ? (
                    <button
                      onClick={() =>
                        e.type === "directory"
                          ? handleDeleteDirectory(e.name)
                          : handleDeleteFile(e.name)
                      }
                      style={{
                        color: "#b91c1c",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        padding: "2px 6px",
                        fontSize: 11,
                      }}
                    >
                      Delete
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderFileEditor = () => {
    if (!selectedWs || fileMode !== "edit") return null;

    return (
      <div style={{ marginTop: 16, padding: 16, border: "1px solid #e5e7eb", borderRadius: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <button
            onClick={() => setFileMode("browse")}
            style={{ padding: "4px 8px", fontSize: 11 }}
          >
            ← Back
          </button>
          <span style={{ fontWeight: 600, marginLeft: 8 }}>{editingPath}</span>
        </div>
        <textarea
          value={editingContent}
          onChange={(e) => setEditingContent(e.target.value)}
          style={{ width: "100%", height: 300, fontFamily: "monospace", fontSize: 12 }}
        />
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button
            onClick={handleSaveFile}
            disabled={saving}
            style={{ background: "#16a34a", color: "#fff", border: "none", cursor: "pointer", padding: "6px 12px" }}
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            onClick={() => setFileMode("browse")}
            style={{ padding: "6px 12px" }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  };

  return (
    <div>
      <h1>Workspaces</h1>
      {state === "loading" && <div style={{ marginBottom: 16, color: "#6b7280" }}>Loading…</div>}
      {state === "error" && (
        <div
          style={{
            marginBottom: 16,
            color: "#b91c1c",
            padding: 8,
            background: "#fef2f2",
            border: "1px solid #fecaca",
            borderRadius: 6,
          }}
        >
          {error}
        </div>
      )}
      <button onClick={refresh} style={{ marginBottom: 16, padding: "6px 12px" }}>
        Refresh
      </button>
      {renderForm()}
      {workspaces.length === 0 && state === "success" && (
        <div style={{ color: "#6b7280", marginBottom: 16 }}>No workspaces yet.</div>
      )}
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "1px solid #e5e7eb" }}>
            <th style={{ padding: 8, fontWeight: 600 }}>Name</th>
            <th style={{ padding: 8, fontWeight: 600 }}>Type</th>
            <th style={{ padding: 8, fontWeight: 600 }}>Root path</th>
            <th style={{ padding: 8, fontWeight: 600 }}>Write</th>
            <th style={{ padding: 8, fontWeight: 600 }}>ID</th>
            <th style={{ padding: 8, fontWeight: 600 }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {workspaces.map((w) => (
            <tr key={w.id} style={{ borderBottom: "1px solid #e5e7eb" }}>
              <td style={{ padding: 8 }}>{w.name}</td>
              <td style={{ padding: 8 }}>{w.type}</td>
              <td style={{ padding: 8, fontSize: 12, color: "#6b7280" }}>{w.rootPath}</td>
              <td style={{ padding: 8 }}>{w.writeEnabled ? "enabled" : "disabled"}</td>
              <td style={{ padding: 8, fontSize: 11, color: "#9ca3af" }}>{w.id}</td>
              <td style={{ padding: 8 }}>{renderWorkspaceActions(w)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {selectedWs && renderFileBrowser()}
      {fileMode === "edit" && renderFileEditor()}
    </div>
  );
}
