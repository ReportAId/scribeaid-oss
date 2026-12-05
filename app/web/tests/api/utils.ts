import { Api } from "shared-types";
import type { Page } from "@playwright/test";

/**
 * The app exposes its service layer on `window.testApi` (see src/main.tsx).
 * These suites are not part of the app's tsconfig, so the global augmentation
 * declared there is not in scope here and the shape is asserted locally.
 */
type TestWindow = typeof window & { testApi: Api };

export async function getApiHandle(page: Page) {
  return await page.evaluateHandle(() => (window as TestWindow).testApi);
}

export async function clearLocalStorage(page: Page) {
  await page.evaluate(() => localStorage.clear());
  console.log("Local storage cleared");
}
