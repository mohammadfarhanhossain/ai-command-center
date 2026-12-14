import { type ReactNode } from "react";

type AppShellProps = {
  current: string;
  onNavigate: (to: string) => void;
  children: ReactNode;
};

const NAV = [
  { to: "/", label: "Overview" },
  { to: "/workspaces", label: "Workspaces" },
  { to: "/settings", label: "Settings" },
];

export default function AppShell({ current, onNavigate, children }: AppShellProps) {
  return (
    <div style={{ display: "flex", height: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <nav
        style={{
          width: 220,
          padding: 16,
          background: "#f3f4f6",
          borderRight: "1px solid #e5e7eb",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 24 }}>
          SAW AI Command Center
        </div>
        {NAV.map((item) => (
          <button
            key={item.to}
            onClick={() => onNavigate(item.to)}
            style={{
              padding: "8px 12px",
              textAlign: "left",
              border: "none",
              background: current === item.to ? "#2563eb" : "transparent",
              color: current === item.to ? "#ffffff" : "#374151",
              cursor: "pointer",
              borderRadius: 6,
              fontSize: 14,
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <main style={{ flex: 1, padding: 24, overflowY: "auto" }}>{children}</main>
    </div>
  );
}
