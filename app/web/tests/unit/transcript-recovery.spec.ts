import { expect, test } from "@playwright/test";
import { recoverTranscript } from "../../src/lib/transcript-recovery";

const audio = new Blob(["x"], { type: "audio/webm" });

test("uses the backup transcript when it works", async () => {
  const result = await recoverTranscript("uno", {
    read: async () => audio,
    transcribe: async () => " uno due tre ",
  });
  expect(result).toEqual({ status: "recovered", text: "uno due tre" });
});

test("reports a failure instead of silently using the partial live text", async () => {
  const result = await recoverTranscript("uno", {
    read: async () => audio,
    transcribe: async () => {
      throw new Error("502");
    },
  });
  expect(result).toEqual({ status: "failed", text: "uno" });
});

test("an empty backup transcript is a failure too", async () => {
  const result = await recoverTranscript("uno", {
    read: async () => audio,
    transcribe: async () => "  ",
  });
  expect(result.status).toBe("failed");
});

test("without a backup the live text is all there is", async () => {
  const missing = await recoverTranscript("uno", {
    read: async () => null,
    transcribe: async () => "never",
  });
  expect(missing).toEqual({ status: "no-backup", text: "uno" });
  const unreadable = await recoverTranscript("uno", {
    read: async () => {
      throw new Error("IndexedDB blocked");
    },
    transcribe: async () => "never",
  });
  expect(unreadable.status).toBe("no-backup");
});
