import { expect, test } from "@playwright/test";
import { TranscriptionProvider } from "../../../shared/browser/src/transcription/provider";
import type { Logger } from "../../../shared/browser/src/logger";

const CLINICAL_MARKER = "CLINICAL_PAYLOAD_DO_NOT_LOG_7f39";

class FakeWebSocket {
  static current: FakeWebSocket;

  readonly OPEN = 1;
  readyState = this.OPEN;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(_url: string) {
    FakeWebSocket.current = this;
  }

  send(_message: string) {}
  close() {}

  emit(payload: string) {
    this.onmessage?.({ data: payload } as MessageEvent);
  }
}

test("clinical WebSocket payloads never reach browser logs", async () => {
  const originalWebSocket = globalThis.WebSocket;
  const runtimeGlobals = globalThis as typeof globalThis & {
    __WEBSOCKET_URL__?: string;
  };
  const originalWebSocketUrl = runtimeGlobals.__WEBSOCKET_URL__;
  const capturedLogs: unknown[][] = [];
  const logger = {
    debug: (...args: unknown[]) => capturedLogs.push(args),
    info: (...args: unknown[]) => capturedLogs.push(args),
    warn: (...args: unknown[]) => capturedLogs.push(args),
    error: (...args: unknown[]) => capturedLogs.push(args),
  } as unknown as Logger;

  globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
  runtimeGlobals.__WEBSOCKET_URL__ = "ws://logging.test";

  try {
    const provider = new TranscriptionProvider({ logger });
    const chunks: string[] = [];
    const finalTranscriptions: string[] = [];
    const errors: string[] = [];
    provider.onChunk((chunk) => chunks.push(chunk));
    provider.onComplete((text) => finalTranscriptions.push(text));
    provider.onError((error) => errors.push(error.message));

    const initialized = provider.init();
    FakeWebSocket.current.onopen?.();
    await initialized;

    FakeWebSocket.current.emit(
      JSON.stringify({ type: "transcription_chunk", text: CLINICAL_MARKER }),
    );
    FakeWebSocket.current.emit(
      JSON.stringify({ type: "final_transcription", text: CLINICAL_MARKER }),
    );
    FakeWebSocket.current.emit(
      JSON.stringify({ type: "error", message: CLINICAL_MARKER }),
    );
    FakeWebSocket.current.emit(
      JSON.stringify({ type: CLINICAL_MARKER, value: CLINICAL_MARKER }),
    );
    FakeWebSocket.current.emit(CLINICAL_MARKER);

    expect(chunks).toEqual([CLINICAL_MARKER]);
    expect(finalTranscriptions).toEqual([CLINICAL_MARKER]);
    expect(errors).toEqual([CLINICAL_MARKER]);
    expect(JSON.stringify(capturedLogs)).not.toContain(CLINICAL_MARKER);
  } finally {
    globalThis.WebSocket = originalWebSocket;
    if (originalWebSocketUrl === undefined) {
      delete runtimeGlobals.__WEBSOCKET_URL__;
    } else {
      runtimeGlobals.__WEBSOCKET_URL__ = originalWebSocketUrl;
    }
  }
});
