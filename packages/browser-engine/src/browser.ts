import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import type { BrowserEngine } from "./types.js";

let browserInstance: Browser | null = null;
let pageInstance: Page | null = null;

/**
 * Locate a Chromium executable for launch():
 * 1. SAW_CHROMIUM_PATH / PLAYWRIGHT_CHROMIUM_PATH env overrides
 * 2. Browser bundled with the desktop sidecar (prepare-sidecar copies the
 *    Playwright Chromium build into resources/node_modules/@saw/browser-engine/
 *    browsers/chromium/ — the installed app has no ms-playwright cache)
 * 3. Undefined -> Playwright's own cache resolution (dev machines)
 */
export function resolveChromiumExecutable(): string | undefined {
  const fromEnv =
    process.env.SAW_CHROMIUM_PATH || process.env.PLAYWRIGHT_CHROMIUM_PATH;
  if (fromEnv) return fromEnv;
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    // dist layout (node_modules/@saw/browser-engine/dist -> package root)
    join(here, "..", "browsers", "chromium", "chrome.exe"),
    // bundled server.mjs layout (resources/server.mjs -> resources/node_modules/...)
    join(here, "node_modules", "@saw", "browser-engine", "browsers", "chromium", "chrome.exe"),
    join(here, "browsers", "chromium", "chrome.exe"),
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

export function createBrowser(headless = true): BrowserEngine {
  return {
    async navigate(url: string) {
      if (!browserInstance) {
        const executablePath = resolveChromiumExecutable();
        browserInstance = await chromium.launch({
          headless,
          ...(executablePath ? { executablePath } : {}),
        });
      }
      if (!pageInstance) {
        pageInstance = await browserInstance.newPage();
      }
      await pageInstance.goto(url);
    },
    async extract(selector: string) {
      if (!pageInstance) {
        throw new Error("Browser not navigated. Call navigate() first.");
      }
      return (await pageInstance.textContent(selector)) ?? "";
    },
    async close() {
      if (pageInstance) {
        await pageInstance.close();
        pageInstance = null;
      }
      if (browserInstance) {
        await browserInstance.close();
        browserInstance = null;
      }
    },
  };
}
