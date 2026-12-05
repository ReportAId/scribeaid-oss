import type { ITranscriptionProvider } from "shared-types";
import { resolveWebSocketBaseUrl } from "../backend-url";
import { Logger } from "../logger";

const KNOWN_HALLUCINATIONS = [
  /Grazie per la visione!?/i,
  /Grazie per aver guardato questo video.?/,
  /Sottotitoli creati dalla comunità Amara.org/i,
  /Sottotitoli creati dalla comunità Amara.org/,
  /Sottotitoli di Sottotitoli di Amara.org/,
  /Sottotitoli e revisione al canale di Amara.org/,
  /Sottotitoli e revisione a cura di Amara.org/,
  /Sottotitoli e revisione a cura di QTSS.?/,
  /Sottotitoli a cura di QTSS/,
  /Grazie per aver guardato questo video.?/i,
  /Cerco il sarcasmo/i,
  /Grazie per aver guardato il video!?/i,
  /Grazie per l'attenzione/i,
  /Sottotitoli e revisione a cura di QTSS.../i,
  /www.mesmerism.info/i,
  /Anche che tutti gli studiандo unniscono la Ohio-Cita e la situazione.?/i,
];

export class TranscriptionProvider implements ITranscriptionProvider {
  private url = resolveWebSocketBaseUrl() + "/transcribe";
  private ws: WebSocket | null = null;
  private startListeners: Set<() => void> = new Set();
  private chunkListeners: Set<(chunk: string) => void> = new Set();
  private completeListeners: Set<(fullText: string) => void> = new Set();
  private errorListeners: Set<(error: Error) => void> = new Set();
  private logger: Logger;
  private silencePlaceholder = "[silence]";

  constructor(deps: { logger?: Logger } = {}) {
    this.logger = deps.logger ?? new Logger(this.constructor.name);
  }

  private filterHallucinations(text: string): string {
    let filtered = text;
    for (const pattern of KNOWN_HALLUCINATIONS) {
      filtered = filtered.replace(pattern, this.silencePlaceholder).trim();
    }
    return filtered;
  }

  // Text of every chunk received in this session. The final text is built
  // from it, so it survives reconnects (each one is a new server session).
  private parts: string[] = [];
  // Messages sent while disconnected, flushed on (re)connect.
  private queue: string[] = [];
  private done = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private stopTimeoutMs = 30_000;

  init() {
    this.parts = [];
    this.queue = [];
    this.done = false;
    this.reconnectAttempts = 0;
    return this.connect(true);
  }

  private connect(first: boolean) {
    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      let opened = false;

      ws.onmessage = (event) => this.handleMessage(event);

      ws.onopen = () => {
        opened = true;
        this.reconnectAttempts = 0;
        if (first) {
          this.logger.info("WebSocket connection established");
          this.startListeners.forEach((callback) => callback());
        } else {
          this.logger.info("WebSocket reconnected");
        }
        const pending = this.queue;
        this.queue = [];
        pending.forEach((message) => ws.send(message));
        resolve();
      };

      ws.onerror = () => {
        this.logger.error("WebSocket error observed");
        // The first connection failing is reported to the caller; only drops
        // after a successful start are retried.
        if (first && !opened) this.done = true;
        reject(new Error("WebSocket connection error"));
      };

      // A drop mid-visit (network, sleep, server restart): reconnect and keep
      // queueing audio meanwhile, instead of silently losing the rest.
      ws.onclose = () => {
        if (this.ws !== ws || this.done) return;
        this.logger.warn("WebSocket closed unexpectedly, reconnecting");
        // Chunks in flight when the connection dropped may be lost.
        this.errorListeners.forEach((callback) =>
          callback(new Error("Connessione alla trascrizione interrotta.")),
        );
        this.scheduleReconnect();
      };
    });
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.done) return;
    const delay = Math.min(1_000 * 2 ** this.reconnectAttempts, 10_000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect(false).catch(() => {
        // onclose follows the failed attempt and schedules the next one
      });
    }, delay);
  }

  private send(message: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(message);
    } else {
      this.logger.warn("WebSocket not connected, queueing message");
      this.queue.push(message);
    }
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    if (this.stopTimer) clearTimeout(this.stopTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.stopTimer = null;
    this.reconnectTimer = null;
    const fullText = this.parts.join(" ");
    this.logger.debug("Final transcription ready", {
      characters: fullText.length,
    });
    this.completeListeners.forEach((callback) => callback(fullText));
    this.ws?.close();
  }

  private handleMessage(event: MessageEvent) {
    const data = this.parseMessage(event);
    if (data?.chunk) {
      this.logger.debug("Transcription chunk received", {
        characters: data.chunk.length,
      });
      this.parts.push(data.chunk);
      const filteredChunk = this.filterHallucinations(data.chunk);
      this.chunkListeners.forEach((callback) => callback(filteredChunk));
    } else if (data?.final !== undefined) {
      this.finish();
    } else if (data?.error) {
      this.logger.error("Transcription service error received");
      this.errorListeners.forEach((callback) => callback(data.error));
    } else {
      this.logger.error("Unknown WebSocket message format received");
    }
  }

  async stop() {
    this.logger.info("Stopping transcription");
    this.send(JSON.stringify({ type: "stop" }));
    // Never leave the visit hanging: if the server does not answer (still
    // disconnected, or stuck), finish with the text received so far.
    this.stopTimer = setTimeout(() => {
      if (this.done) return;
      this.logger.error("No final transcription, finishing with partial text");
      this.errorListeners.forEach((callback) =>
        callback(
          new Error(
            "Il server di trascrizione non ha risposto: la trascrizione potrebbe essere incompleta.",
          ),
        ),
      );
      this.finish();
    }, this.stopTimeoutMs);
  }

  sendAudioChunk(audio: string, mime: string) {
    this.send(
      JSON.stringify({
        type: "audio_chunk",
        audio, // Base64 encoded audio data
        mime, // MIME type of the audio data
      }),
    );
  }

  onStart(callback: () => void): () => void {
    this.logger.debug("Registering onStart listener");
    this.startListeners.add(callback);
    return () => {
      this.logger.debug("Unregistering onStart listener");
      this.startListeners.delete(callback);
    };
  }

  onChunk(callback: (chunk: string) => void): () => void {
    this.logger.debug("Registering onChunk listener");
    this.chunkListeners.add(callback);
    return () => {
      this.logger.debug("Unregistering onChunk listener");
      this.chunkListeners.delete(callback);
    };
  }

  onError(callback: (error: Error) => void): () => void {
    this.logger.debug("Registering onError listener");
    this.errorListeners.add(callback);
    return () => {
      this.logger.debug("Unregistering onError listener");
      this.errorListeners.delete(callback);
    };
  }

  onComplete(callback: (fullText: string) => void): () => void {
    this.logger.debug("Registering onComplete listener");
    this.completeListeners.add(callback);
    return () => {
      this.logger.debug("Unregistering onComplete listener");
      this.completeListeners.delete(callback);
    };
  }

  private parseMessage(event: MessageEvent) {
    try {
      const message = JSON.parse(event.data);
      if (message.type === "transcription_chunk") {
        return { chunk: message.text };
      } else if (message.type === "final_transcription") {
        return { final: message.text ?? "" };
      } else if (message.type === "error") {
        return { error: new Error(message.message) };
      } else {
        this.logger.error("Unknown WebSocket message type");
        return null;
      }
    } catch {
      this.logger.error("Failed to parse WebSocket message");
    }
  }
}
