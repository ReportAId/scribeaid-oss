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

  init() {
    return new Promise<void>((resolve, reject) => {
      this.ws = new WebSocket(this.url);

      this.ws.onmessage = (event) => {
        const data = this.parseMessage(event);
        if (data?.chunk) {
          this.logger.debug("Transcription chunk received", {
            characters: data.chunk.length,
          });
          const filteredChunk = this.filterHallucinations(data.chunk);
          this.chunkListeners.forEach((callback) => callback(filteredChunk));
        } else if (data?.final) {
          this.logger.debug("Final transcription received", {
            characters: data.final.length,
          });
          this.completeListeners.forEach((callback) => callback(data.final));
        } else if (data?.error) {
          this.logger.error("Transcription service error received");
          this.errorListeners.forEach((callback) => callback(data.error));
        } else {
          this.logger.error("Unknown WebSocket message format received");
        }
      };

      this.ws.onopen = () => {
        this.logger.info("WebSocket connection established");
        this.startListeners.forEach((callback) => callback());
        resolve();
      };

      this.ws.onerror = () => {
        this.logger.error("WebSocket error observed");
        reject(new Error("WebSocket connection error"));
      };
    });
  }

  async stop() {
    this.logger.info("Stopping transcription");
    this.sendStopSignal();
  }

  sendStopSignal() {
    if (!this.ws) {
      this.logger.error("Cannot send stop signal: WebSocket not initialized");
      return;
    }
    if (this.ws.readyState !== this.ws.OPEN) {
      this.logger.error("Cannot send stop signal: WebSocket not connected");
    }
    this.logger.debug("Sending stop signal to transcription service");
    const message = JSON.stringify({ type: "stop" });
    this.ws.send(message);
  }

  sendAudioChunk(audio: string, mime: string) {
    if (!this.ws) {
      this.logger.error("Cannot send audio chunk: WebSocket not initialized");
      return;
    }
    if (this.ws.readyState !== this.ws.OPEN) {
      this.logger.error("Cannot send audio chunk: WebSocket not connected");
    }

    const message = JSON.stringify({
      type: "audio_chunk",
      audio, // Base64 encoded audio data
      mime, // MIME type of the audio data
    });

    this.ws.send(message);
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
        return { final: message.text };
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
