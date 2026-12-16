import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  rmSync,
  writeFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  lstatSync,
  readlink,
  copyFile,
} from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const copyFileAsync = promisify(copyFile);
const readlinkAsync = promisify(readlink);

// Find workspace root by looking for pnpm-workspace.yaml
function findWorkspaceRoot(startDir) {
  let dir = resolve(startDir);
  while (true) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) {
      return dir;
    }
    const parent = resolve(dir, "..");
    if (parent === dir) {
      throw new Error("Could not find workspace root (pnpm-workspace.yaml not found)");
    }
    dir = parent;
  }
}

const WORKSPACE_ROOT = findWorkspaceRoot(process.cwd());
const TAURI_DIR = join(WORKSPACE_ROOT, "apps", "desktop", "src-tauri");
const RESOURCES_DIR = join(TAURI_DIR, "resources");
const COMPILE_SCRIPT = join(WORKSPACE_ROOT, "scripts", "compile-sidecar.cjs");

function log(msg) {
  console.log(`[prepare-sidecar] ${msg}`);
}

function run(cmd, args, opts = {}) {
  log(`$ ${cmd} ${args.join(" ")}`);
  // .cmd shims (pnpm.cmd on Windows) cannot be spawned without a shell, and
  // shell spawning does not quote args — quote any arg containing spaces.
  const useShell = process.platform === "win32" && cmd.endsWith(".cmd");
  const shellArgs = useShell
    ? args.map((a) => (a.includes(" ") ? `"${a}"` : a))
    : args;
  const result = spawnSync(cmd, shellArgs, {
    stdio: "inherit",
    cwd: opts.cwd || WORKSPACE_ROOT,
    shell: useShell,
    ...opts,
  });
  if (result.status !== 0) {
    throw new Error(`Command failed: ${cmd} ${args.join(" ")} (exit ${result.status})`);
  }
  return result;
}

async function copyDirRecursive(src, dest) {
  mkdirSync(dest, { recursive: true });
  const entries = readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);
    if (entry.isSymbolicLink()) {
      const target = await readlinkAsync(srcPath);
      const targetResolved = resolve(src, target);
      if (existsSync(targetResolved)) {
        const targetStat = statSync(targetResolved);
        if (targetStat.isDirectory()) {
          await copyDirRecursive(targetResolved, destPath);
        } else {
          await copyFileAsync(targetResolved, destPath);
        }
      }
    } else if (entry.isDirectory()) {
      await copyDirRecursive(srcPath, destPath);
    } else {
      await copyFileAsync(srcPath, destPath);
    }
  }
}

// Remove build-only / dev-only artifacts from the deployed node_modules:
// - tsx/esbuild/@types: dev tooling, never used by the compiled sidecar
// - react/react-dom/scheduler: pulled in transitively by langgraph-sdk's
//   React entry point; the server never loads it
// - better-sqlite3: keep only the compiled native addon
function pruneNodeModules(nm) {
  const removeTop = ["tsx", "esbuild", "@esbuild", "@types", "react", "react-dom", "scheduler"];
  for (const name of removeTop) {
    rmSync(join(nm, name), { recursive: true, force: true });
  }

  const bs3 = join(nm, "better-sqlite3");
  if (existsSync(bs3)) {
    rmSync(join(bs3, "deps"), { recursive: true, force: true });
    rmSync(join(bs3, "src"), { recursive: true, force: true });
    rmSync(join(bs3, "binding.gyp"), { force: true });
    const buildDir = join(bs3, "build");
    if (existsSync(buildDir)) {
      const walkDelete = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const p = join(dir, entry.name);
          if (entry.isDirectory()) {
            walkDelete(p);
          } else if (entry.name !== "better_sqlite3.node") {
            rmSync(p, { force: true });
          }
        }
      };
      walkDelete(buildDir);
    }
  }
}

async function main() {
  log("Preparing Tauri sidecar for SAW AI Command Center API");
  // Step 1: Compile the API TypeScript to JavaScript
  log("Step 1: Compiling @saw/api TypeScript");
  run("node", [COMPILE_SCRIPT]);

  // Step 2: Deploy production dependencies (hoisted layout) and copy into
  // resources/. A plain copy of apps/api/node_modules misses transitive deps
  // (pnpm isolated layout) and leaves absolute junctions that break when
  // installed. `pnpm deploy --config.node-linker=hoisted` produces a flat,
  // self-contained node_modules with production deps only.
  log("Step 2: Deploying production dependencies into resources/");
  const stagingDir = join(WORKSPACE_ROOT, "tmp", "sidecar-deploy");
  rmSync(stagingDir, { recursive: true, force: true });
  const pnpmCmd = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  run(pnpmCmd, [
    "--filter",
    "@saw/api",
    "deploy",
    "--prod",
    "--config.node-linker=hoisted",
    stagingDir,
  ]);
  const destNodeModules = join(RESOURCES_DIR, "node_modules");
  rmSync(destNodeModules, { recursive: true, force: true });
  await copyDirRecursive(join(stagingDir, "node_modules"), destNodeModules);
  rmSync(stagingDir, { recursive: true, force: true });
  pruneNodeModules(destNodeModules);
  log("  node_modules deployed, copied, and pruned");

  // Step 3: Create resources/package.json
  log("Step 3: Creating resources/package.json");
  const apiPkg = JSON.parse(
    readFileSync(join(WORKSPACE_ROOT, "apps", "api", "package.json"), "utf8")
  );
  const sidecarPkg = {
    name: "@saw/api-sidecar",
    version: "0.1.0",
    private: true,
    description: "Bundled SAW API sidecar for Tauri desktop",
    main: "server.mjs",
    type: "module",
    dependencies: { ...(apiPkg.dependencies || {}) },
  };
  writeFileSync(
    join(RESOURCES_DIR, "package.json"),
    JSON.stringify(sidecarPkg, null, 2) + "\n"
  );

  // Step 4: Bundle Playwright Chromium next to @saw/browser-engine so the
  // installed app can launch a browser on machines without a Playwright
  // browser cache. Source: local ms-playwright cache (PLAYWRIGHT_BROWSERS_PATH
  // or %LOCALAPPDATA%/ms-playwright). Missing cache only warns — dev
  // machines fall back to Playwright's own resolution.
  log("Step 4: Bundling Chromium for @saw/browser-engine");
  const browsersRoot =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    join(process.env.LOCALAPPDATA || "", "ms-playwright");
  const chromiumDir = readdirSync(browsersRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith("chromium-"))
    .sort((a, b) => b.name.localeCompare(a.name))[0];
  // Playwright renamed chrome-win -> chrome-win64 in newer builds; accept both.
  const chromiumCandidates = chromiumDir
    ? ["chrome-win64", "chrome-win"].map((sub) => join(browsersRoot, chromiumDir.name, sub))
    : [];
  const chromiumSrc = chromiumCandidates.find((dir) => existsSync(join(dir, "chrome.exe"))) ?? null;
  if (chromiumSrc && existsSync(join(chromiumSrc, "chrome.exe"))) {
    const dest = join(
      RESOURCES_DIR,
      "node_modules",
      "@saw",
      "browser-engine",
      "browsers",
      "chromium"
    );
    rmSync(dest, { recursive: true, force: true });
    await copyDirRecursive(chromiumSrc, dest);
    log(`  Chromium bundled: ${chromiumSrc} -> ${dest}`);
  } else {
    log(
      `  WARNING: Chromium browser cache not found under ${browsersRoot} — ` +
        "run `npx playwright install chromium` on the build machine to bundle it. " +
        "Browser automation will fail on machines without a Playwright cache."
    );
  }

  log("Sidecar preparation complete.");
  log(`Resources directory: ${RESOURCES_DIR}`);
  log("Place node.exe in this directory for production sidecar bundling.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
