import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, existsSync, readdirSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";

const WORKSPACE_ROOT = resolve(process.cwd(), "..", "..");
const API_DIR = join(WORKSPACE_ROOT, "apps", "api");
const TAURI_DIR = join(WORKSPACE_ROOT, "apps", "desktop", "src-tauri");
const RESOURCES_DIR = join(TAURI_DIR, "resources");
const API_DIST_DIR = join(RESOURCES_DIR, "api-dist");

function log(msg) {
  console.log(`[prepare-sidecar] ${msg}`);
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

// Compile TypeScript using the TypeScript compiler API via Node.js
function compileTypeScript(entryDir, outDir) {
  const ts = require("typescript");
  const configPath = ts.findConfigFile(entryDir, ts.fileExists, "tsconfig.json");
  if (!configPath) {
    throw new Error(`Could not find tsconfig.json in ${entryDir}`);
  }

  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsedConfig = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    entryDir
  );

  // Override output settings
  parsedConfig.options.outDir = outDir;
  parsedConfig.options.declaration = false;
  parsedConfig.options.emitDeclarationOnly = false;

  const host = ts.createCompilerHost(parsedConfig.options);
  const sourceFiles = parsedConfig.fileNames.map((f) => {
    return ts.createSourceFile(
      f,
      ts.sys.readFile(f)!,
      ts.ScriptTarget.Latest,
      true
    );
  });

  // Use transpileModule for each file (simpler than full program emit)
  // Actually, let's use the full program approach
  const program = ts.createProgram(parsedConfig.fileNames, parsedConfig.options, host);
  const emitResult = program.emit();

  const diagnostics = [
    ...ts.getPreEmitDiagnostics(program),
    ...emitResult.diagnostics,
  ];

  if (diagnostics.length > 0) {
    for (const d of diagnostics) {
      const message = ts.flattenDiagnosticMessageText(d.messageText, " ");
      const file = d.file ? d.file.fileName : "unknown";
      const line = d.file ? d.file.getLineAndCharacterOfPosition(d.start!).line + 1 : 0;
      console.error(`${file}(${line}): ${message}`);
    }
    throw new Error(`TypeScript compilation failed with ${diagnostics.length} error(s)`);
  }

  log(`TypeScript compilation complete: ${emitResult.emitFiles.length} file(s) emitted`);
}

function main() {
  log("Preparing Tauri sidecar for AI Command Center API");

  // Step 1: Compile the API TypeScript to JavaScript
  log("Step 1: Compiling @saw/api TypeScript");
  const tmpDist = join(WORKSPACE_ROOT, "tmp", "sidecar-dist");
  rmSync(tmpDist, { recursive: true, force: true });
  mkdirSync(tmpDist, { recursive: true });

  compileTypeScript(API_DIR, tmpDist);

  // Step 2: Clean and prepare resources/api-dist
  log("Step 2: Preparing resources/api-dist");
  rmSync(API_DIST_DIR, { recursive: true, force: true });
  mkdirSync(API_DIST_DIR, { recursive: true });

  copyDir(tmpDist, API_DIST_DIR);

  // Step 3: Create resources/package.json with production dependencies
  log("Step 3: Creating resources/package.json");
  const fs = require("node:fs");
  const apiPkg = JSON.parse(fs.readFileSync(join(API_DIR, "package.json"), "utf8"));
  const sidecarPkg = {
    name: "@saw/api-sidecar",
    version: "0.1.0",
    private: true,
    description: "Bundled SAW API sidecar for Tauri desktop",
    main: "server.mjs",
    type: "module",
    dependencies: { ...(apiPkg.dependencies || {}) },
  };
  writeFileSync(join(RESOURCES_DIR, "package.json"), JSON.stringify(sidecarPkg, null, 2) + "\n");

  // Step 4: Install production dependencies into resources/
  log("Step 4: Installing production dependencies");
  run("npm", ["install", "--production", "--no-audit", "--no-fund"], { cwd: RESOURCES_DIR });

  // Step 5: Clean up temp
  rmSync(tmpDist, { recursive: true, force: true });

  log("Sidecar preparation complete.");
  log(`Resources directory: ${RESOURCES_DIR}`);
  log("Place node.exe in this directory for production sidecar bundling.");
}

main();
