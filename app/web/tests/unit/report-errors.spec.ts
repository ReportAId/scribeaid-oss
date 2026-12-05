import { expect, test } from "@playwright/test";
import {
  ReportGenerationError,
  ReportProvider,
} from "../../../shared/browser/src/report/provider";

const runtimeGlobals = globalThis as typeof globalThis & {
  __API_URL__?: string;
};
const originalFetch = globalThis.fetch;

function respond(status: number, body: string) {
  globalThis.fetch = (async () =>
    new Response(body, { status, statusText: "Bad Gateway" })) as typeof fetch;
}

const generate = () =>
  new ReportProvider()
    .generateReport({ transcription: "x", templateSections: [] })
    .catch((e) => e);

test.beforeEach(() => {
  runtimeGlobals.__API_URL__ = "https://scribe.test/api";
});
test.afterEach(() => {
  globalThis.fetch = originalFetch;
  delete runtimeGlobals.__API_URL__;
});

test("the server's message reaches the doctor", async () => {
  respond(502, JSON.stringify({ detail: "Referto non generato." }));
  const error = await generate();
  expect(error).toBeInstanceOf(ReportGenerationError);
  expect(error.message).toBe("Referto non generato.");
});

test("a response without a message is a generic error", async () => {
  respond(502, "<html>proxy error</html>");
  const error = await generate();
  expect(error).not.toBeInstanceOf(ReportGenerationError);
  expect(error.message).toMatch(/Bad Gateway/);
});
