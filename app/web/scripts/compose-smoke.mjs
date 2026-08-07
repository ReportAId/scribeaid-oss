import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";

const baseUrl = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3000";

function browserLaunchOptions() {
  const configuredPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (configuredPath) return { executablePath: configuredPath };

  const macChrome =
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (process.platform === "darwin" && existsSync(macChrome)) {
    return { executablePath: macChrome };
  }
  return {};
}

function expectedWebSocketUrl(url) {
  const expected = new URL(url);
  expected.protocol = expected.protocol === "https:" ? "wss:" : "ws:";
  expected.pathname = "/ws/transcribe";
  expected.search = "";
  expected.hash = "";
  return expected.toString();
}

const apiResponse = await fetch(new URL("/api/health", baseUrl));
if (!apiResponse.ok) {
  throw new Error(`/api/health returned HTTP ${apiResponse.status}`);
}
const health = await apiResponse.json();
if (health.status !== "healthy") {
  throw new Error(
    `/api/health returned unexpected payload: ${JSON.stringify(health)}`,
  );
}

const browser = await chromium.launch(browserLaunchOptions());
try {
  const page = await browser.newPage();
  const pageResponse = await page.goto(baseUrl);
  if (!pageResponse?.ok()) {
    throw new Error(
      `Web application returned HTTP ${pageResponse?.status() ?? "unknown"}`,
    );
  }

  await page.waitForFunction(() => Boolean(window.testApi));
  const websocketPromise = page.waitForEvent("websocket", { timeout: 10_000 });
  await page.evaluate(async () => {
    try {
      await window.testApi.startTranscription();
    } catch {
      // The default smoke environment has no transcription provider credentials.
    }
  });

  const websocket = await websocketPromise;
  const expected = expectedWebSocketUrl(baseUrl);
  if (websocket.url() !== expected) {
    throw new Error(`Expected WebSocket ${expected}, got ${websocket.url()}`);
  }

  console.log(`Web: ${pageResponse.status()} ${baseUrl}`);
  console.log(`API: ${apiResponse.status} ${new URL("/api/health", baseUrl)}`);
  console.log(`WebSocket: ${websocket.url()}`);
} finally {
  await browser.close();
}
