import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createBrowser } from "./browser.js";
import type { BrowserEngine } from "./types.js";

describe("browser-engine", () => {
  test("createBrowser returns a BrowserEngine with navigate, extract, close", () => {
    const browser = createBrowser(true);
    assert.strictEqual(typeof browser.navigate, "function");
    assert.strictEqual(typeof browser.extract, "function");
    assert.strictEqual(typeof browser.close, "function");
  });

  test("extract throws when not navigated", async () => {
    const browser = createBrowser(true);
    await assert.rejects(browser.extract("body"), /Browser not navigated/);
    await browser.close();
  });

  test("close does not throw when never navigated", async () => {
    const browser = createBrowser(true);
    await assert.doesNotReject(browser.close());
  });
});
