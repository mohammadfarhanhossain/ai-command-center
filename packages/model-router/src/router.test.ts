import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createRouter } from "./router.js";
import type { ModelRouter } from "./types.js";

describe("model-router", () => {
  test("createRouter returns a ModelRouter with route and listModels", () => {
    const router = createRouter({});
    assert.strictEqual(typeof router.route, "function");
    assert.strictEqual(typeof router.listModels, "function");
  });

  test("listModels returns an array when no API key is configured", async () => {
    const router = createRouter({});
    const models = await router.listModels();
    assert.ok(Array.isArray(models));
  });

  test("route throws when no API key is available", async () => {
    const router = createRouter({});
    await assert.rejects(
      router.route("gpt-4o-mini", [{ role: "user", content: "hi" }]),
      /Error/
    );
  });
});
