import { expect, test } from "@playwright/test";
import { TranscriptionProvider } from "../../../shared/browser/src/transcription/provider";
import type { Logger } from "../../../shared/browser/src/logger";

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];

  readyState = 0;
  sent: Array<{ type: string }> = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(_url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(message: string) {
    this.sent.push(JSON.parse(message));
  }
  close() {
    this.readyState = 3;
  }

  open() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }
  drop() {
    this.readyState = 3;
    this.onclose?.();
  }
  fail() {
    this.readyState = 3;
    this.onerror?.();
    this.onclose?.();
  }
  emit(payload: object) {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent);
  }
}

const silentLogger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
} as unknown as Logger;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const latest = () => FakeWebSocket.instances.at(-1)!;

function setup() {
  FakeWebSocket.instances = [];
  const provider = new TranscriptionProvider({ logger: silentLogger });
  const finals: string[] = [];
  const errors: string[] = [];
  provider.onComplete((text) => finals.push(text));
  provider.onError((error) => errors.push(error.message));
  return { provider, finals, errors };
}

const originalWebSocket = globalThis.WebSocket;
const runtimeGlobals = globalThis as typeof globalThis & {
  __WEBSOCKET_URL__?: string;
};
test.beforeEach(() => {
  globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
  runtimeGlobals.__WEBSOCKET_URL__ = "ws://reconnect.test";
});
test.afterEach(() => {
  globalThis.WebSocket = originalWebSocket;
  delete runtimeGlobals.__WEBSOCKET_URL__;
});

test("a dropped connection reconnects, flushes queued audio and keeps the text", async () => {
  const { provider, finals, errors } = setup();
  const started = provider.init();
  latest().open();
  await started;

  provider.sendAudioChunk("AAA", "audio/webm");
  latest().emit({ type: "transcription_chunk", text: "uno" });
  latest().drop();
  // The drop is reported, so the page can fall back to the audio backup.
  expect(errors).toEqual(["Connessione alla trascrizione interrotta."]);

  // Audio recorded while offline is queued, not lost.
  provider.sendAudioChunk("BBB", "audio/webm");
  await sleep(1_100);
  expect(FakeWebSocket.instances).toHaveLength(2);
  latest().open();
  expect(latest().sent).toEqual([
    { type: "audio_chunk", audio: "BBB", mime: "audio/webm" },
  ]);

  latest().emit({ type: "transcription_chunk", text: "due" });
  await provider.stop();
  expect(latest().sent.at(-1)).toEqual({ type: "stop" });
  // The new server session only knows "due": the final text keeps both.
  latest().emit({ type: "final_transcription", text: "due" });
  expect(finals).toEqual(["uno due"]);
});

test("stop finishes with partial text when the server never answers", async () => {
  const { provider, finals, errors } = setup();
  (provider as unknown as { stopTimeoutMs: number }).stopTimeoutMs = 50;
  const started = provider.init();
  latest().open();
  await started;

  latest().emit({ type: "transcription_chunk", text: "uno" });
  latest().drop();
  await provider.stop();
  await sleep(100);

  expect(finals).toEqual(["uno"]);
  // One for the drop, one for the missing final answer.
  expect(errors).toHaveLength(2);
});

test("a failed first connection is reported and not retried", async () => {
  const { provider } = setup();
  const started = provider.init();
  latest().fail();
  await expect(started).rejects.toThrow();
  await sleep(1_100);
  expect(FakeWebSocket.instances).toHaveLength(1);
});
