import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createAgent } from "./agent.js";
import type { Agent } from "./types.js";

describe("agent-core", () => {
  test("createAgent returns an Agent with id, workspaceId, and run method", () => {
    const workspaceId = "ws-123";
    const agent = createAgent(workspaceId);
    assert.strictEqual(typeof agent.id, "string");
    assert.strictEqual(agent.id.length, 36);
    assert.strictEqual(agent.workspaceId, workspaceId);
    assert.strictEqual(typeof agent.run, "function");
  });

  test("two agents have different ids", () => {
    const a1 = createAgent("ws-1");
    const a2 = createAgent("ws-1");
    assert.notStrictEqual(a1.id, a2.id);
  });

  test("run returns output and steps", async () => {
    const agent = createAgent("ws-test");
    const result = await agent.run("hello");
    assert.strictEqual(typeof result.output, "string");
    assert.strictEqual(typeof result.steps, "number");
    assert.strictEqual(result.steps, 1);
  });
});
