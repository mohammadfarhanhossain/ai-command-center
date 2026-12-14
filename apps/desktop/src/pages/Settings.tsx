import { useEffect, useState } from "react";
import { apiBase, getAppInfo } from "../lib/api";

export default function Settings() {
  const [config, setConfig] = useState<{ host: string; port: string; dataDir: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAppInfo()
      .then((info) => {
        if (cancelled) return;
        setConfig({
          host: info.host ?? "",
          port: info.port !== undefined ? String(info.port) : "",
          dataDir: info.dataDir ?? "",
        });
      })
      .catch(() => {
        if (cancelled) return;
        const match = apiBase().match(/^https?:\/\/([^:]+):(\d+)/);
        setConfig({
          host: match?.[1] ?? "",
          port: match?.[2] ?? "",
          dataDir: "",
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <h1>Settings</h1>
      <p>The session token is never displayed.</p>
      <table style={{ borderCollapse: "collapse" }}>
        <tbody>
          <tr>
            <td style={{ padding: 8, borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Host</td>
            <td style={{ padding: 8, borderBottom: "1px solid #e5e7eb" }}>{config?.host ?? "—"}</td>
          </tr>
          <tr>
            <td style={{ padding: 8, borderBottom: "1px solid #e5e7eb", fontWeight: 600 }}>Port</td>
            <td style={{ padding: 8, borderBottom: "1px solid #e5e7eb" }}>{config?.port ?? "—"}</td>
          </tr>
          <tr>
            <td style={{ padding: 8, fontWeight: 600 }}>Data directory</td>
            <td style={{ padding: 8 }}>{config?.dataDir ?? "—"}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
