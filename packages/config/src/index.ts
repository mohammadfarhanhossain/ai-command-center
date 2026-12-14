import { homedir } from "node:os";
import { join } from "node:path";

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 0;
const APP_NAME = "SAW-AI-Command-Center";

export type SawConfig = {
  readonly host: string;
  readonly port: number;
  readonly sessionToken: string;
  readonly dataDir: string;
  readonly allowEmptyToken: boolean;
};

function parsePort(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 65535 || !Number.isInteger(parsed)) {
    throw new Error(`SAW_PORT must be an integer between 0 and 65535, got ${JSON.stringify(raw)}`);
  }
  return parsed;
}

function defaultDataDir(env: NodeJS.ProcessEnv): string {
  const localAppData = env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
  return join(localAppData, APP_NAME);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): SawConfig {
  const host = env.SAW_HOST ?? DEFAULT_HOST;
  if (host !== DEFAULT_HOST) {
    throw new Error(`SAW_HOST must be "${DEFAULT_HOST}", got ${JSON.stringify(host)}`);
  }

  const port = parsePort(env.SAW_PORT, DEFAULT_PORT);

  const sessionToken = env.SAW_SESSION_TOKEN ?? "";
  const allowEmptyToken = env.SAW_ALLOW_EMPTY_TOKEN === "1";
  if (sessionToken === "" && allowEmptyToken && env.NODE_ENV === "production") {
    throw new Error("SAW_ALLOW_EMPTY_TOKEN must not be used in production. Set a random SAW_SESSION_TOKEN.");
  }
  if (sessionToken === "" && !allowEmptyToken) {
    throw new Error("SAW_SESSION_TOKEN is required. Set SAW_ALLOW_EMPTY_TOKEN=1 for tests only.");
  }

  const dataDir = env.SAW_DATA_DIR ?? defaultDataDir(env);

  return {
    host,
    port,
    sessionToken,
    dataDir,
    allowEmptyToken,
  };
}
