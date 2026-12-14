import { useEffect, useState } from "react";
import { type HealthResponse, type AppInfoResponse, getHealth, getAppInfo } from "../lib/api";

type State = "idle" | "loading" | "success" | "error";

export default function Overview() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfoResponse | null>(null);
  const [healthState, setHealthState] = useState<State>("idle");
  const [infoState, setInfoState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setHealthState("loading");
      setInfoState("loading");
      setError(null);
      try {
        const [h, info] = await Promise.all([getHealth(), getAppInfo()]);
        if (!cancelled) {
          setHealth(h);
          setAppInfo(info);
          setHealthState("success");
          setInfoState("success");
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setHealthState("error");
          setInfoState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const renderState = (label: string, state: State, content: JSX.Element) => {
    if (state === "loading") {
      return (
        <div style={{ marginBottom: 16, color: "#6b7280" }}>{label}…</div>
      );
    }
    if (state === "error") {
      return (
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
          {label} failed: {error}
        </div>
      );
    }
    if (state === "idle") {
      return null;
    }
    return content;
  };

  return (
    <div>
      <h1>Overview</h1>
      {renderState("Health", healthState, (
        <div style={{ marginBottom: 16 }}>
          <p>Status: <strong>{health?.status}</strong></p>
          <p>Service: {health?.service}</p>
          <p>Version: {health?.version}</p>
          <p>Timestamp: {health?.timestamp}</p>
        </div>
      ))}
      {renderState("App info", infoState, (
        <div>
          <p>Name: <strong>{appInfo?.name}</strong></p>
          <p>Version: {appInfo?.version}</p>
          <p>Phase: {appInfo?.phase}</p>
        </div>
      ))}
    </div>
  );
}
