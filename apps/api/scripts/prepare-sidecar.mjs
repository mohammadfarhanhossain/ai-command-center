// Builds the production API sidecar bundle + copies the Node runtime.
// Output (gitignored, generated):
//   apps/desktop/src-tauri/resources/server.mjs
//   apps/desktop/src-tauri/resources/node.exe
// Run: pnpm --filter @saw/api exec node scripts/prepare-sidecar.mjs
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const apiDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const resourcesDir = join(apiDir, "..", "desktop", "src-tauri", "resources");
mkdirSync(resourcesDir, { recursive: true });

await build({
  entryPoints: [join(apiDir, "src/index.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: join(resourcesDir, "server.mjs"),
  logLevel: "info",
});

cpSync(process.execPath, join(resourcesDir, "node.exe"));
console.log("sidecar prepared:", resourcesDir);
