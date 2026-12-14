import { existsSync, realpathSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";

const NUL = "\0";

export function assertInsideRoot(candidate: string, root: string): string {
  if (candidate === undefined || candidate === null || candidate === "") {
    throw new Error("Path must not be empty");
  }
  if (typeof candidate !== "string") {
    throw new Error("Path must be a string");
  }
  if (candidate.includes(NUL)) {
    throw new Error("Path must not contain NUL bytes");
  }
  if (root === undefined || root === null || root === "") {
    throw new Error("Root must not be empty");
  }
  if (root.includes(NUL)) {
    throw new Error("Root must not contain NUL bytes");
  }

  const rootResolved = resolve(root);
  const resolved = resolve(rootResolved, candidate);

  const inside =
    resolved === rootResolved || resolved.startsWith(rootResolved + sep);
  if (!inside) {
    throw new Error(`Path is outside root: ${candidate}`);
  }

  return resolved;
}

export function assertExistingDirectory(candidate: string): string {
  if (candidate === undefined || candidate === null || candidate === "") {
    throw new Error("Path must not be empty");
  }
  if (candidate.includes(NUL)) {
    throw new Error("Path must not contain NUL bytes");
  }

  const resolved = resolve(candidate);

  if (!existsSync(resolved)) {
    throw new Error(`Path does not exist: ${candidate}`);
  }

  let stat: ReturnType<typeof statSync>;
  try {
    stat = statSync(resolved);
  } catch {
    throw new Error(`Unable to stat path: ${candidate}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Path is not a directory: ${candidate}`);
  }

  let real: string;
  try {
    real = realpathSync(resolved);
  } catch {
    throw new Error(`Unable to resolve path: ${candidate}`);
  }
  if (real !== resolved) {
    throw new Error(`Symlink escape detected: ${candidate}`);
  }

  return resolved;
}
