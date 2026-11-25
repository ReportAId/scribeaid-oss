// Renders documento-tecnico.html to documento-tecnico.pdf (A4).
// Run from the repository root, after `make deps-web`:
//   node docs/documento-tecnico/build-pdf.mjs
// Uses the Playwright already installed for the web app's tests; if Chromium is
// missing, install it with `cd app/web && pnpm exec playwright install chromium`,
// or point CHROMIUM_PATH at an existing Chrome/Chromium binary.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../app/web/package.json"));
const { chromium } = require("@playwright/test");

const source = path.join(here, "documento-tecnico.html");
const target = path.join(here, "documento-tecnico.pdf");

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage();
  await page.goto(`file://${source}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: target, preferCSSPageSize: true, printBackground: true, tagged: true });
  console.log(`Wrote ${path.relative(process.cwd(), target)}`);
} finally {
  await browser.close();
}
