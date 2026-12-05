import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
  await clearLocalStorage(page);
});

test.afterEach(async ({ page }) => {
  // if transcription is active, end it
  const api = await getApiHandle(page);
  const status = await page.evaluate(
    (handle: Api) => handle.getTranscriptionStatus(),
    api,
  );
  if (status.isTranscribing) {
    console.log("Transcription still active, ending it.");
    await page.evaluate((handle: Api) => handle.endTranscription(), api);
  }
});

test("should connect and disconnect from transcription service", async ({
  page,
}) => {
  // Stand in for the backend's /ws/transcribe socket (which streams to the
  // speech-to-text provider): answer "stop" with the final transcription.
  const received: string[] = [];
  let closed = false;
  await page.routeWebSocket("**/transcribe", (ws) => {
    ws.onMessage((message) => {
      const { type } = JSON.parse(message.toString());
      received.push(type);
      if (type === "stop") {
        ws.send(JSON.stringify({ type: "final_transcription", text: "" }));
      }
    });
    ws.onClose(() => {
      closed = true;
    });
  });
  // The WebSocket route is installed on navigation
  await page.reload();

  const api = await getApiHandle(page);
  // Start a new transcription session: resolves once the socket is open
  await page.evaluate((handle: Api) => handle.startTranscription(), api);

  // Check status isTranscribing is true
  expect(
    await page.evaluate((handle: Api) => handle.getTranscriptionStatus(), api),
  ).toMatchObject({ isTranscribing: true, error: null });

  // Stop the transcription session
  await page.evaluate((handle: Api) => handle.endTranscription(), api);

  // The stop request reached the server and the client closed the socket
  await expect.poll(() => closed).toBe(true);
  expect(received).toEqual(["stop"]);

  // Check status isTranscribing is false
  expect(
    await page.evaluate((handle: Api) => handle.getTranscriptionStatus(), api),
  ).toMatchObject({ isTranscribing: false, error: null });
});

test.skip("should receive transcript chunk by chunk", async ({ page }) => {
  const api = await getApiHandle(page);

  // Start a new transcription session
  await page.evaluate((handle: Api) => handle.startTranscription(), api);

  // Forward audio chunks to the transcription service as they are recorded
  await page.evaluate((handle: Api) => {
    handle.onRecordedChunk((chunk, mime) => {
      console.log("Sending recorded chunk to transcription service", {
        chunk: chunk.slice(0, 30) + "...",
        mime,
        firstBytes: chunk.slice(0, 50),
        lastBytes: chunk.slice(-50),
      });
      handle.sendTranscriptionAudioChunk(chunk, mime);
    });
  }, api);

  // Initiate recording
  await page.evaluate((handle: Api) => {
    return handle.startRecording();
  }, api);

  // Expose function to check that onTranscriptionChunk is called
  const chunks: string[] = [];
  await page.exposeFunction("onTranscriptionChunkFake", (chunk: string) => {
    console.log("Received transcription chunk:", chunk);
    chunks.push(chunk);
  });

  // Listen for transcription chunks and log them
  await page.evaluate((handle: Api) => {
    handle.onTranscriptionChunk((chunk) => {
      // Call the exposed fake function to log the chunk
      (
        window as typeof window & {
          onTranscriptionChunkFake: (c: string) => void;
        }
      ).onTranscriptionChunkFake(chunk);
    });
  }, api);

  // Wait for some time to accumulate transcription
  test.setTimeout(120_000); // set timeout to 2 minutes for this test
  await expect
    .poll(() => chunks.length, {
      message: "Waiting for transcription chunks",
      intervals: [
        5_000, 10_000, 15_000, 20_000, 30_000, 40_000, 50_000, 60_000,
      ],
      timeout: 60_000,
    })
    .toBeGreaterThan(0);

  // Stop recording and transcription
  await page.evaluate(async (handle: Api) => {
    await handle.stopRecording();
    handle.endTranscription();
  }, api);
});
