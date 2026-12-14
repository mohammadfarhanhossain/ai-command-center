import { useState } from "react";
import AppShell from "./layouts/AppShell.tsx";
import Overview from "./pages/Overview.tsx";
import Workspaces from "./pages/Workspaces.tsx";
import Settings from "./pages/Settings.tsx";

const PAGES: Record<string, () => JSX.Element> = {
  "/": Overview,
  "/workspaces": Workspaces,
  "/settings": Settings,
};

export default function App() {
  const [current, setCurrent] = useState("/");

  const Page = PAGES[current] ?? Overview;

  return (
    <AppShell current={current} onNavigate={setCurrent}>
      <Page />
    </AppShell>
  );
}
