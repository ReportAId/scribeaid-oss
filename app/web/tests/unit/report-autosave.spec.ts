import { expect, test } from "@playwright/test";
import {
  createSaveQueue,
  flushReportEdits,
  registerReportFlusher,
} from "../../src/lib/report-autosave";

test("a failed save makes the flush report failure", async () => {
  const queue = createSaveQueue(
    () => "edited",
    "original",
    () => Promise.reject(new Error("offline")),
  );
  expect(await queue.flush()).toBe(false);
  expect(queue.isSaved("edited")).toBe(false);
});

test("a later flush retries and succeeds after a failure", async () => {
  let fail = true;
  const saves: string[] = [];
  const states: string[] = [];
  const queue = createSaveQueue(
    () => "edited",
    "original",
    async (value) => {
      if (fail) throw new Error("offline");
      saves.push(value);
    },
    (state) => states.push(state),
  );
  expect(await queue.flush()).toBe(false);
  fail = false;
  expect(await queue.flush()).toBe(true);
  expect(saves).toEqual(["edited"]);
  expect(queue.isSaved("edited")).toBe(true);
  expect(states).toEqual(["saving", "error", "saving", "saved"]);
});

test("nothing to save counts as saved", async () => {
  const queue = createSaveQueue(
    () => "same",
    "same",
    () => Promise.reject(new Error("must not be called")),
  );
  expect(await queue.flush()).toBe(true);
});

test("flushReportEdits fails when any section fails to save", async () => {
  const ok = registerReportFlusher(async () => true);
  const failing = registerReportFlusher(async () => false);
  expect(await flushReportEdits()).toBe(false);
  failing();
  expect(await flushReportEdits()).toBe(true);
  ok();
});
