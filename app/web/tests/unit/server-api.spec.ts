import { expect, test } from "@playwright/test";
import {
  ApiError,
  apiGetOrNull,
  apiList,
  apiRequest,
} from "../../../shared/browser/src/server-api";

type Call = { url: string; init: RequestInit };
const runtimeGlobals = globalThis as typeof globalThis & {
  __API_URL__?: string;
};
const originalFetch = globalThis.fetch;
let calls: Call[];

function respond(...responses: Array<{ status: number; body?: unknown }>) {
  calls = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift()!;
    return new Response(
      next.body === undefined ? null : JSON.stringify(next.body),
      { status: next.status },
    );
  }) as typeof fetch;
}

test.beforeEach(() => {
  runtimeGlobals.__API_URL__ = "https://scribe.test/api";
});
test.afterEach(() => {
  globalThis.fetch = originalFetch;
  delete runtimeGlobals.__API_URL__;
});

test("keys are snake_case on the wire and camelCase in the app", async () => {
  respond({ status: 200, body: { fiscal_code: "X", birth_date: "1980" } });
  const patient = await apiRequest<{ fiscalCode: string }>(
    "POST",
    "/patients",
    {
      body: { fiscalCode: "X", birthDate: "1980" },
    },
  );
  expect(calls[0].url).toBe("https://scribe.test/api/v1/patients");
  expect(JSON.parse(calls[0].init.body as string)).toEqual({
    fiscal_code: "X",
    birth_date: "1980",
  });
  expect(patient).toEqual({ fiscalCode: "X", birthDate: "1980" });
});

test("a 404 is null, other errors carry the API error code", async () => {
  respond({
    status: 404,
    body: { error: { code: "not_found", message: "x" } },
  });
  expect(await apiGetOrNull("/doctor")).toBeNull();

  respond({
    status: 409,
    body: { error: { code: "report_exists", message: "dup" } },
  });
  const error = await apiRequest("POST", "/reports", { body: {} }).catch(
    (e) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect(error.code).toBe("report_exists");
});

test("lists follow the cursor until the last page", async () => {
  respond(
    { status: 200, body: { items: [{ id: "1" }], next_cursor: "abc" } },
    { status: 200, body: { items: [{ id: "2" }], next_cursor: null } },
  );
  const items = await apiList<{ id: string }>("/visits", { patientId: "p" });
  expect(items.map((item) => item.id)).toEqual(["1", "2"]);
  expect(calls[0].url).toBe(
    "https://scribe.test/api/v1/visits?patient_id=p&limit=100",
  );
  expect(calls[1].url).toContain("cursor=abc");
});
