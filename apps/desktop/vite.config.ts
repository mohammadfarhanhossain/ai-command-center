import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev-only API proxy: browser calls stay relative (no token in the bundle);
// the proxy injects the Authorization header server-side from the
// SAW_SESSION_TOKEN env var. Production (Tauri) injects window globals.
const apiTarget = `http://127.0.0.1:${process.env.SAW_PORT || "4310"}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
    proxy: {
      "/api": {
        target: apiTarget,
        configure(proxy) {
          proxy.on("proxyReq", (proxyReq) => {
            const token = process.env.SAW_SESSION_TOKEN || process.env.VITE_SAW_API_TOKEN || "";
            if (token) {
              proxyReq.setHeader("Authorization", `Bearer ${token}`);
            }
          });
        },
      },
    },
  },
  preview: {
    port: 5173,
  },
});
