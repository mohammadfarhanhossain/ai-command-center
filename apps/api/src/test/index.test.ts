import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { type AddressInfo } from "node:net";
import { join, resolve, sep } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "../index";
import { loadConfig } from "@saw/config";
import { assertInsideRoot, assertExistingDirectory } from "@saw/shared";
import { WorkspaceRegistry, ConflictError } from "../services/workspace-registry";
import { healthResponseSchema, appInfoResponseSchema, browseResponseSchema } from "@saw/contracts";

function envGuard(fn: () => void): void {
  const keys = ["SAW_HOST", "SAW_PORT", "SAW_SESSION_TOKEN", "SAW_ALLOW_EMPTY_TOKEN", "SAW_DATA_DIR"];
  const saved: Record<string, string | undefined> = {};
  for (const key of keys) {
    saved[key] = process.env[key];
  }
  process.env.SAW_ALLOW_EMPTY_TOKEN = "1";
  try {
    fn();
  } finally {
    for (const key of keys) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  }
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "saw-test-"));
}

function removeDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

async function withApi(
  fn: (context: { base: string; token: string; dataDir: string; address: string | AddressInfo | null }) => Promise<void>,
): Promise<void> {
  const keys = ["SAW_HOST", "SAW_PORT", "SAW_SESSION_TOKEN", "SAW_ALLOW_EMPTY_TOKEN", "SAW_DATA_DIR"];
  const saved: Record<string, string | undefined> = {};
  for (const key of keys) {
    saved[key] = process.env[key];
  }
  const dataDir = tempDir();
  process.env.SAW_DATA_DIR = dataDir;
  process.env.SAW_PORT = "0";
  process.env.SAW_ALLOW_EMPTY_TOKEN = "1";
  const { app, registry, config } = createApp();
  const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;
  try {
    await fn({ base, token: config.sessionToken, dataDir, address });
  } finally {
    server.close();
    await new Promise<void>((resolve) => server.once("close", resolve));
    registry.close();
    removeDir(dataDir);
    for (const key of keys) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  }
}

function authHeaders(token: string): HeadersInit {
  return { authorization: `Bearer ${token}` };
}

describe("config", () => {
  test("loadConfig defaults host to 127.0.0.1 and port to 0", () => {
    envGuard(() => {
      process.env.SAW_HOST = "127.0.0.1";
      delete process.env.SAW_PORT;
      const cfg = loadConfig();
      assert.strictEqual(cfg.host, "127.0.0.1");
      assert.strictEqual(cfg.port, 0);
      assert.strictEqual(cfg.dataDir, join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "SAW-AI-Command-Center"));
    });
  });

  test("loadConfig rejects non-loopback host", () => {
    envGuard(() => {
      process.env.SAW_HOST = "0.0.0.0";
      process.env.SAW_ALLOW_EMPTY_TOKEN = "1";
      assert.throws(() => loadConfig(), /SAW_HOST/);
    });
  });

  test("loadConfig rejects empty token unless SAW_ALLOW_EMPTY_TOKEN=1", () => {
    envGuard(() => {
      delete process.env.SAW_SESSION_TOKEN;
      delete process.env.SAW_ALLOW_EMPTY_TOKEN;
      assert.throws(() => loadConfig(), /SAW_SESSION_TOKEN/);
      process.env.SAW_ALLOW_EMPTY_TOKEN = "1";
      const cfg = loadConfig();
      assert.strictEqual(cfg.sessionToken, "");
      assert.strictEqual(cfg.allowEmptyToken, true);
    });
  });

  test("loadConfig rejects empty token bypass in production", () => {
    const savedNodeEnv = process.env.NODE_ENV;
    try {
      envGuard(() => {
        process.env.NODE_ENV = "production";
        delete process.env.SAW_SESSION_TOKEN;
        process.env.SAW_ALLOW_EMPTY_TOKEN = "1";
        assert.throws(() => loadConfig(), /production/);
      });
    } finally {
      if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = savedNodeEnv;
    }
  });

  test("corrupt registry fails closed and is left untouched", () => {
    const dataDir = tempDir();
    try {
      const registryPath = join(dataDir, "registry.sqlite");
      const garbage = "this is not a sqlite database";
      writeFileSync(registryPath, garbage, "utf8");
      assert.throws(() => new WorkspaceRegistry(dataDir));
      // File must not have been overwritten with an empty state.
      assert.strictEqual(readFileSync(registryPath, "utf8"), garbage);
    } finally {
      removeDir(dataDir);
    }
  });

  test("duplicate external path is detected case-insensitively (Windows)", { skip: process.platform !== "win32" }, () => {
    const dataDir = tempDir();
    const extDir = tempDir();
    let registry: WorkspaceRegistry | undefined;
    try {
      registry = new WorkspaceRegistry(dataDir);
      registry!.registerExternal({ name: "proj", rootPath: extDir });
      const upper = extDir.toUpperCase();
      if (upper !== extDir) {
        assert.throws(
          () => registry!.registerExternal({ name: "again", rootPath: upper }),
          ConflictError,
        );
      }
    } finally {
      registry?.close();
      removeDir(dataDir);
      removeDir(extDir);
    }
  });
});

describe("shared paths", () => {
  test("assertInsideRoot rejects parent-directory escape", () => {
    const root = tempDir();
    try {
      assert.throws(() => assertInsideRoot(`..${sep}Windows`, root));
    } finally {
      removeDir(root);
    }
  });

  test("assertInsideRoot accepts path inside root", () => {
    const root = tempDir();
    try {
      const resolved = assertInsideRoot("sub\\folder", root);
      assert.strictEqual(resolved, resolve(root, "sub\\folder"));
    } finally {
      removeDir(root);
    }
  });

  test("assertExistingDirectory rejects missing path", () => {
    assert.throws(() => assertExistingDirectory(join(tmpdir(), `saw-missing-${Date.now()}`)));
  });
});

describe("api", () => {
  test("missing token returns 401", async () => {
    await withApi(async ({ base }) => {
      const res = await fetch(`${base}/api/v1/health`);
      assert.strictEqual(res.status, 401);
    });
  });

  test("wrong token returns 401", async () => {
    await withApi(async ({ base }) => {
      const res = await fetch(`${base}/api/v1/health`, { headers: { authorization: "Bearer wrong" } });
      assert.strictEqual(res.status, 401);
    });
  });

  test("authenticated health returns ok with parseable timestamp", async () => {
    await withApi(async ({ base, token }) => {
      const res = await fetch(`${base}/api/v1/health`, { headers: authHeaders(token) });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      healthResponseSchema.parse(body);
      assert.strictEqual(body.status, "ok");
      assert.strictEqual(body.service, "saw-api");
      assert.match(body.timestamp, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });

  test("app info returns name, version, phase", async () => {
    await withApi(async ({ base, token }) => {
      const res = await fetch(`${base}/api/v1/app/info`, { headers: authHeaders(token) });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      appInfoResponseSchema.parse(body);
      assert.strictEqual(body.name, "AI Command Center");
      assert.strictEqual(body.version, "0.1.0");
      assert.strictEqual(body.phase, 1);
    });
  });

  test("server binds loopback only", async () => {
    await withApi(async ({ address }) => {
      if (typeof address === "object" && address !== null) {
        assert.strictEqual(address.family, "IPv4");
        assert.strictEqual(address.address, "127.0.0.1");
      }
    });
  });

  test("workspace lifecycle: create, list, restart persistence, external register, unregister", async () => {
    await withApi(async ({ base, token, dataDir }) => {
      const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
        method: "POST",
        headers: { ...authHeaders(token), "content-type": "application/json" },
        body: JSON.stringify({ name: "experiments" }),
      });
      assert.strictEqual(createRes.status, 201);
      const created = await createRes.json();
      assert.match(created.id, /^[0-9a-f-]{36}$/);
      assert.strictEqual(created.type, "managed");
      assert.strictEqual(created.name, "experiments");
      assert.ok(existsSync(created.rootPath));
      assert.ok(created.rootPath.startsWith(join(dataDir, "workspaces")));

      const listRes = await fetch(`${base}/api/v1/workspaces`, { headers: authHeaders(token) });
      assert.strictEqual(listRes.status, 200);
      const list = await listRes.json();
      assert.strictEqual(list.workspaces.length, 1);
      assert.strictEqual(list.workspaces[0].id, created.id);

      const restarted = new WorkspaceRegistry(dataDir);
      assert.deepStrictEqual(restarted.list().map((w) => w.id), [created.id]);
      restarted.close();

      const extDir = tempDir();
      writeFileSync(join(extDir, "keep.txt"), "do not delete");
      try {
        const extRes = await fetch(`${base}/api/v1/workspaces`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "my project", rootPath: extDir }),
        });
        assert.strictEqual(extRes.status, 201);
        const ext = await extRes.json();
        assert.strictEqual(ext.type, "external");
        assert.strictEqual(ext.rootPath, extDir);

        const dupRes = await fetch(`${base}/api/v1/workspaces`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "again", rootPath: extDir }),
        });
        assert.strictEqual(dupRes.status, 409);

        const missing = join(tmpdir(), `saw-missing-${Date.now()}`);
        const missRes = await fetch(`${base}/api/v1/workspaces`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "nope", rootPath: missing }),
        });
        assert.strictEqual(missRes.status, 400);
        assert.ok(!existsSync(missing));

        const getRes = await fetch(`${base}/api/v1/workspaces/${ext.id}`, { headers: authHeaders(token) });
        assert.strictEqual(getRes.status, 200);

        const notFound = await fetch(`${base}/api/v1/workspaces/00000000-0000-0000-0000-000000000000`, { headers: authHeaders(token) });
        assert.strictEqual(notFound.status, 404);

        const badId = await fetch(`${base}/api/v1/workspaces/not-a-uuid`, { headers: authHeaders(token) });
        assert.strictEqual(badId.status, 400);

        const emptyManaged = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "" }),
        });
        assert.strictEqual(emptyManaged.status, 400);

        const delRes = await fetch(`${base}/api/v1/workspaces/${ext.id}`, {
          method: "DELETE",
          headers: authHeaders(token),
        });
        assert.strictEqual(delRes.status, 200);
        assert.ok(existsSync(extDir));

        const listAfter = await (await fetch(`${base}/api/v1/workspaces`, { headers: authHeaders(token) })).json();
        assert.strictEqual(listAfter.workspaces.length, 1);
        assert.strictEqual(listAfter.workspaces[0].id, created.id);
      } finally {
        removeDir(extDir);
      }
    });
  });

  describe("browse", () => {
    test("browse root lists directory entries", async () => {
      await withApi(async ({ base, token }) => {
        const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "browse-test" }),
        });
        assert.strictEqual(createRes.status, 201);
        const created = await createRes.json();

        // Create a file and a subdirectory inside the managed workspace.
        const subDir = join(created.rootPath, "subdir");
        mkdirSync(subDir, { recursive: true });
        writeFileSync(join(created.rootPath, "hello.txt"), "hello world");
        writeFileSync(join(subDir, "nested.txt"), "nested");

        const res = await fetch(`${base}/api/v1/workspaces/${created.id}/browse`, {
          headers: authHeaders(token),
        });
        assert.strictEqual(res.status, 200);
        const body = await res.json();
        browseResponseSchema.parse(body);
        assert.strictEqual(body.workspaceId, created.id);
        assert.strictEqual(body.path, "");
        const names = body.entries.map((e: { name: string }) => e.name).sort();
        assert.ok(names.includes("hello.txt"));
        assert.ok(names.includes("subdir"));
        const fileEntry = body.entries.find((e: { name: string; type: string; size?: number }) => e.name === "hello.txt");
        assert.strictEqual(fileEntry.type, "file");
        assert.strictEqual(fileEntry.size, 11);
        const dirEntry = body.entries.find((e: { name: string; type: string }) => e.name === "subdir");
        assert.strictEqual(dirEntry.type, "directory");

        removeDir(subDir);
      });
    });

    test("browse subdirectory works", async () => {
      await withApi(async ({ base, token }) => {
        const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "browse-sub" }),
        });
        assert.strictEqual(createRes.status, 201);
        const created = await createRes.json();

        const subDir = join(created.rootPath, "subdir");
        mkdirSync(subDir, { recursive: true });
        writeFileSync(join(subDir, "deep.txt"), "deep");

        const res = await fetch(`${base}/api/v1/workspaces/${created.id}/browse?path=subdir`, {
          headers: authHeaders(token),
        });
        assert.strictEqual(res.status, 200);
        const body = await res.json();
        browseResponseSchema.parse(body);
        assert.strictEqual(body.path, "subdir");
        assert.strictEqual(body.entries.length, 1);
        assert.strictEqual(body.entries[0].name, "deep.txt");
        assert.strictEqual(body.entries[0].type, "file");

        removeDir(subDir);
      });
    });

    test("browse path traversal returns 400", async () => {
      await withApi(async ({ base, token }) => {
        const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "browse-traversal" }),
        });
        assert.strictEqual(createRes.status, 201);
        const created = await createRes.json();

        const res = await fetch(`${base}/api/v1/workspaces/${created.id}/browse?path=..`, {
          headers: authHeaders(token),
        });
        assert.strictEqual(res.status, 400);
      });
    });

    test("browse unknown workspace id returns 404", async () => {
      await withApi(async ({ base, token }) => {
        const res = await fetch(`${base}/api/v1/workspaces/00000000-0000-0000-0000-000000000000/browse`, {
          headers: authHeaders(token),
        });
        assert.strictEqual(res.status, 404);
      });
    });
  });

  describe("file write/delete", () => {
    test("write file then read back via browse", async () => {
      await withApi(async ({ base, token }) => {
        // First enable write permission via the registry directly.
        const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "file-test" }),
        });
        assert.strictEqual(createRes.status, 201);
        const created = await createRes.json();

        // Write is disabled by default -> 403.
        const writeDisabled = await fetch(`${base}/api/v1/workspaces/${created.id}/file`, {
          method: "PUT",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "hello.txt", content: "hello world" }),
        });
        assert.strictEqual(writeDisabled.status, 403);

        // Enable write.
        const enableRes = await fetch(`${base}/api/v1/workspaces/${created.id}/write/enable`, {
          method: "POST",
          headers: authHeaders(token),
        });
        assert.strictEqual(enableRes.status, 200);

        // Now write should work.
        const writeRes = await fetch(`${base}/api/v1/workspaces/${created.id}/file`, {
          method: "PUT",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "hello.txt", content: "hello world" }),
        });
        assert.strictEqual(writeRes.status, 200);
        const writeBody = await writeRes.json();
        assert.strictEqual(writeBody.ok, true);
        assert.strictEqual(writeBody.path, "hello.txt");
        assert.strictEqual(writeBody.size, 11);

        // Read back via browse.
        const browseRes = await fetch(`${base}/api/v1/workspaces/${created.id}/browse`, {
          headers: authHeaders(token),
        });
        assert.strictEqual(browseRes.status, 200);
        const browseBody = await browseRes.json();
        const fileEntry = browseBody.entries.find((e: { name: string }) => e.name === "hello.txt");
        assert.ok(fileEntry);
        assert.strictEqual(fileEntry.type, "file");
        assert.strictEqual(fileEntry.size, 11);

        // Delete the file.
        const delRes = await fetch(`${base}/api/v1/workspaces/${created.id}/file`, {
          method: "DELETE",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "hello.txt" }),
        });
        assert.strictEqual(delRes.status, 200);
        const delBody = await delRes.json();
        assert.strictEqual(delBody.ok, true);
        assert.strictEqual(delBody.path, "hello.txt");

        // Confirm file is gone from browse.
        const browseAfter = await fetch(`${base}/api/v1/workspaces/${created.id}/browse`, {
          headers: authHeaders(token),
        });
        const afterBody = await browseAfter.json();
        assert.strictEqual(afterBody.entries.length, 0);
      });
    });

    test("write path traversal returns 400", async () => {
      await withApi(async ({ base, token }) => {
        const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "file-traversal" }),
        });
        assert.strictEqual(createRes.status, 201);
        const created = await createRes.json();

        const enableRes = await fetch(`${base}/api/v1/workspaces/${created.id}/write/enable`, {
          method: "POST",
          headers: authHeaders(token),
        });
        assert.strictEqual(enableRes.status, 200);

        const res = await fetch(`${base}/api/v1/workspaces/${created.id}/file`, {
          method: "PUT",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "../../etc/passwd", content: "x" }),
        });
        assert.strictEqual(res.status, 400);
      });
    });

    test("write outside root returns 400", async () => {
      await withApi(async ({ base, token }) => {
        const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "file-outside" }),
        });
        assert.strictEqual(createRes.status, 201);
        const created = await createRes.json();

        const enableRes = await fetch(`${base}/api/v1/workspaces/${created.id}/write/enable`, {
          method: "POST",
          headers: authHeaders(token),
        });
        assert.strictEqual(enableRes.status, 200);

        const res = await fetch(`${base}/api/v1/workspaces/${created.id}/file`, {
          method: "PUT",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "../../../tmp/outside.txt", content: "x" }),
        });
        assert.strictEqual(res.status, 400);
      });
    });

    test("create and delete directory", async () => {
      await withApi(async ({ base, token }) => {
        const createRes = await fetch(`${base}/api/v1/workspaces/managed`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ name: "dir-test" }),
        });
        assert.strictEqual(createRes.status, 201);
        const created = await createRes.json();

        const enableRes = await fetch(`${base}/api/v1/workspaces/${created.id}/write/enable`, {
          method: "POST",
          headers: authHeaders(token),
        });
        assert.strictEqual(enableRes.status, 200);

        // Create directory.
        const mkRes = await fetch(`${base}/api/v1/workspaces/${created.id}/directory`, {
          method: "POST",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "newdir" }),
        });
        assert.strictEqual(mkRes.status, 201);
        const mkBody = await mkRes.json();
        assert.strictEqual(mkBody.ok, true);
        assert.strictEqual(mkBody.path, "newdir");

        // Delete empty directory.
        const rmRes = await fetch(`${base}/api/v1/workspaces/${created.id}/directory`, {
          method: "DELETE",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "newdir" }),
        });
        assert.strictEqual(rmRes.status, 200);
        const rmBody = await rmRes.json();
        assert.strictEqual(rmBody.ok, true);
        assert.strictEqual(rmBody.path, "newdir");
      });
    });

    test("file operations on unknown workspace return 404", async () => {
      await withApi(async ({ base, token }) => {
        const res = await fetch(`${base}/api/v1/workspaces/00000000-0000-0000-0000-000000000000/file`, {
          method: "PUT",
          headers: { ...authHeaders(token), "content-type": "application/json" },
          body: JSON.stringify({ path: "x.txt", content: "x" }),
        });
        assert.strictEqual(res.status, 404);
      });
    });
  });
});
