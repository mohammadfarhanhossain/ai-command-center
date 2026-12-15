import { useEffect, useState } from "react";
import { type Workspace, listWorkspaces, registerExternalWorkspace, createManagedWorkspace, unregisterWorkspace } from "../lib/api";

type State = "idle" | "loading" | "success" | "error";

type Mode = "list" | "createManaged" | "registerExternal";

export default function Workspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("list");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [rootPath, setRootPath] = useState("");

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
              <td style={{ padding: 8, fontSize: 11, color: "#9ca3af" }}>{w.id}</td>
              <td style={{ padding: 8 }}>
                <button
                  onClick={() => handleUnregister(w.id)}
                  style={{ color: "#b91c1c", background: "none", border: "none", cursor: "pointer", padding: 4 }}
                >
                  Unregister
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
