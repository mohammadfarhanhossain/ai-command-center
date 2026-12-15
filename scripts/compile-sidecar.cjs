// Compile the SAW API TypeScript to JavaScript for Tauri sidecar bundling.
// Run with: node scripts/compile-sidecar.cjs
const { spawnSync } = require("node:child_process");
const { mkdirSync, rmSync, writeFileSync, existsSync, readdirSync, copyFileSync } = require("node:fs");
const { join, resolve } = require("node:path");

const WORKSPACE_ROOT = resolve(__dirname, "..");
const API_DIR = join(WORKSPACE_ROOT, "apps", "api");
const TAURI_DIR = join(WORKSPACE_ROOT, "apps", "desktop", "src-tauri");
const RESOURCES_DIR = join(TAURI_DIR, "resources");
const API_DIST_DIR = join(RESOURCES_DIR, "api-dist");

const TSC_JS = join(API_DIR, "node_modules", "typescript", "lib", "tsc.js");

function log(msg) {
  console.log(`[compile-sidecar] ${msg}`);
}

function run(cmd, args, opts = {}) {
  log(`$ ${cmd} ${args.join(" ")}`);
  const result = spawnSync(cmd, args, {
    stdio: "inherit",
    cwd: opts.cwd || WORKSPACE_ROOT,
    ...opts,
  });
  if (result.status !== 0) {
    throw new Error(`Command failed: ${cmd} ${args.join(" ")} (exit ${result.status})`);
  }
  return result;
}

function copyDir(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      copyFileSync(srcPath, destPath);
    }
  }
}

function main() {
  log("Compiling @saw/api TypeScript to JavaScript");

  // Step 1: Compile TypeScript to a temp directory
  const tmpDist = join(WORKSPACE_ROOT, "tmp", "sidecar-dist");
  rmSync(tmpDist, { recursive: true, force: true });
  mkdirSync(tmpDist, { recursive: true });

  run("node", [TSC_JS, "--project", join(API_DIR, "tsconfig.json"), "--outDir", tmpDist], {
    cwd: API_DIR,
  });

  // Step 2: Clean and prepare resources/api-dist
  log("Preparing resources/api-dist");
  rmSync(API_DIST_DIR, { recursive: true, force: true });
  mkdirSync(API_DIST_DIR, { recursive: true });

  copyDir(tmpDist, API_DIST_DIR);

  // List output files
  const emitted = [];
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else emitted.push(p);
    }
  }
  walk(API_DIST_DIR);
  log(`Emitted ${emitted.length} file(s):`);
  for (const f of emitted) {
    log(`  ${f}`);
  }

  // Step 3: Clean up temp
  rmSync(tmpDist, { recursive: true, force: true });

  log("TypeScript compilation complete.");
  log("Next: run 'npm install --production' in resources/ to install dependencies.");
  log("Place node.exe in resources/ for production sidecar bundling.");
}

main();
