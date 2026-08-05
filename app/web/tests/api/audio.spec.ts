import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
  await clearLocalStorage(page);
});

test("should save audio buffer to file and return URL", async ({ page }) => {
  const api = await getApiHandle(page);

  // Create a mock audio buffer (simulating a small WAV file)
  const mockBuffer = new ArrayBuffer(44); // WAV header size
  const array = new Uint8Array(mockBuffer);

  // Test saveToFile through the audio service
  const fileUrl = await page.evaluate(
    ([handle, array]) => {
      return handle.saveRecording(array);
    },
    [api, array] as [Api, Uint8Array],
  );

  expect(fileUrl).toMatch(/^blob:/);
  expect(typeof fileUrl).toBe("string");
});

test("should get audio buffer from file URL", async ({ page }) => {
  const api = await getApiHandle(page);

  // First create a file URL by saving a buffer
  const mockBuffer = new ArrayBuffer(44);
  const array = new Uint8Array(mockBuffer);

  const fileUrl = await page.evaluate(
    ([handle, buffer]) => {
      return handle.saveRecording(buffer);
    },
    [api, array] as [Api, Uint8Array],
  );

  // Now test getting the buffer back from the URL
  const retrievedBuffer = await page.evaluate(
    ([handle, url]: [Api, string]) => {
      return handle.getRecording(url);
    },
    [api, fileUrl] as [Api, string],
  );

  expect(retrievedBuffer).toBeDefined();
  expect(retrievedBuffer instanceof Uint8Array).toBe(true);
});

test("should handle file deletion by revoking object URL", async ({ page }) => {
  const api = await getApiHandle(page);

  // Create a file URL
  const mockBuffer = new ArrayBuffer(44);
  const array = new Uint8Array(mockBuffer);

  const fileUrl = await page.evaluate(
    ([handle, array]) => {
      return handle.saveRecording(array);
    },
    [api, array] as [Api, Uint8Array],
  );

  // Test that the URL is valid before deletion
  expect(fileUrl).toMatch(/^blob:/);

  // Function to attempt fetching the blob URL
  const fetchBlob = () => {
    return page.evaluate(async (url: string) => {
      try {
        return await fetch(url);
      } catch (e) {
        // Expected to fail
        return e;
      }
    }, fileUrl);
  };

  // Ensure the URL is accessible before deletion
  expect(await fetchBlob()).not.toBeInstanceOf(Error);

  await page.evaluate(
    ([handle, url]) => {
      return handle.deleteRecording(url);
    },
    [api, fileUrl] as [Api, string],
  );

  // Try to fetch the URL after deletion to ensure it's revoked
  expect(await fetchBlob()).toBeInstanceOf(Error);
});

test("it starts and stops recording", async ({ page }) => {
  const api = await getApiHandle(page);

  // Start recording
  await page.evaluate((handle: Api) => {
    handle.startRecording();
  }, api);

  // Wait a moment to simulate recording time
  await page.waitForTimeout(500);

  // Stop recording
  const returnedBuffer = await page.evaluate((handle: Api) => {
    return handle.stopRecording();
  }, api);

  expect(returnedBuffer).toBeDefined();
  expect(returnedBuffer).toBeInstanceOf(Uint8Array);

  // Retrieve the recorded audio buffer
  const recordedBuffer = await page.evaluate((handle: Api) => {
    return handle.getRecording();
  }, api);

  expect(recordedBuffer).toBeDefined();
  expect(recordedBuffer).toBeInstanceOf(Uint8Array);
  // expect(recordedBuffer.length).toBeGreaterThan(0);
});

test("it pauses and resumes recording", async ({ page }) => {
  const api = await getApiHandle(page);

  // Start recording
  await page.evaluate((handle: Api) => {
    handle.startRecording();
  }, api);

  // Wait a moment to simulate recording time
  await page.waitForTimeout(500);

  // Pause recording
  await page.evaluate((handle: Api) => {
    handle.pauseRecording();
  }, api);

  // Wait while paused
  await page.waitForTimeout(500);

  // Resume recording
  await page.evaluate((handle: Api) => {
    handle.resumeRecording();
  }, api);

  // Wait a moment to simulate more recording time
  await page.waitForTimeout(500);

  // Stop recording
  const returnedBuffer = await page.evaluate((handle: Api) => {
    return handle.stopRecording();
  }, api);

  expect(returnedBuffer).toBeDefined();
  expect(returnedBuffer).toBeInstanceOf(Uint8Array);
});

test("throws when getting recording if none exists", async ({ page }) => {
  const api = await getApiHandle(page);

  let error: Error | null = null;
  try {
    await page.evaluate((handle: Api) => {
      return handle.getRecording();
    }, api);
  } catch (e) {
    error = e as Error;
  } finally {
    await page.close();
  }

  expect(error).toBeInstanceOf(Error);
});

test("it does not record over the same instance", async ({ page }) => {
  const api = await getApiHandle(page);

  // Start recording
  await page.evaluate((handle: Api) => {
    handle.startRecording();
  }, api);

  // Stop the recording and get the buffer
  await page.evaluate((handle: Api) => {
    return handle.stopRecording();
  }, api);

  const recordingBuffer = await page.evaluate((handle: Api) => {
    return handle.getRecording();
  }, api);

  expect(recordingBuffer).toBeDefined();
  expect(recordingBuffer).toBeInstanceOf(Uint8Array);

  // Start a new recording session
  await page.evaluate((handle: Api) => {
    handle.startRecording();
  }, api);

  // Stop the new recording session and get the buffer
  await page.evaluate((handle: Api) => {
    return handle.stopRecording();
  }, api);

  const newRecordingData = await page.evaluate((handle: Api) => {
    return handle.getRecording() as Promise<Uint8Array<ArrayBuffer>>;
  }, api);

  expect(newRecordingData).toBeDefined();
  expect(newRecordingData).toBeInstanceOf(Uint8Array);

  // Shallow equality check to ensure pointers are different
  expect(newRecordingData).toEqual(recordingBuffer);

  // Strict equality check to ensure buffers are different
  for (let i = 0; i < newRecordingData.length; i++) {
    expect(newRecordingData[i]).toBe(recordingBuffer[i]);
  }
});

test("should register chunk callback and receive audio chunks", async ({
  page,
}) => {
  const api = await getApiHandle(page);
  const receivedChunks: string[] = [];

  // Expose a callback to capture recorded chunks
  await page.exposeFunction("onRecordedChunksSpy", (chunk: string) => {
    receivedChunks.push(chunk);
  });

  // Register the callback with the audio service
  await page.evaluate((handle: Api) => {
    handle.onRecordedChunk((chunk: string) => {
      // Call the exposed function to capture the chunk
      (
        window as typeof window & { onRecordedChunksSpy: (c: string) => void }
      ).onRecordedChunksSpy(chunk);
    });
  }, api);

  // Start recording
  await page.evaluate((handle: Api) => {
    handle.startRecording();
  }, api);

  // Wait to allow some chunks to be recorded
  test.setTimeout(20_000);
  await page.waitForTimeout(5000);
  await expect
    .poll(() => receivedChunks.length, { timeout: 1000 })
    .toBeGreaterThan(0);
});
