import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import type { BrowserEngine } from "./types.js";

let browserInstance: Browser | null = null;
let pageInstance: Page | null = null;

export function createBrowser(headless = true): BrowserEngine {
  return {
    async navigate(url: string) {
      if (!browserInstance) {
        browserInstance = await chromium.launch({ headless });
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
