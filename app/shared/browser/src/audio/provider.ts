import { IAudioProvider } from "shared-types";
import { Logger } from "../logger";
import { appendAudioBackup, clearAudioBackup } from "./backup";

// Safari before 18.4 records only audio/mp4; asking it for audio/webm throws.
// Undefined lets the browser use its own default.
function recordingMimeType(): string | undefined {
  return ["audio/webm", "audio/mp4"].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

export class AudioProvider implements IAudioProvider {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private byteStream: ReadableStream<Float32Array> | null = null;

  private chunkListeners = new Set<(chunk: string, mime: string) => void>();
  private startListeners = new Set<() => void>();
  private stopListeners = new Set<() => void>();
  private pauseListeners = new Set<() => void>();
  private resumeListeners = new Set<() => void>();

  private blob: Blob | null = null;
  private timeSlice = 5_000; // 5 seconds
  private isRecording = false;
  private accumulatedChunks: Blob[] = [];
  private mimeType: string | undefined;
  private stopTimer: NodeJS.Timeout | null = null;
  // Resolves once the recorder stopped by stopRecording() has sent its last chunk.
  private flushResolve: (() => void) | null = null;
  private pendingSend: Promise<void> = Promise.resolve();
  // One continuous recorder for the whole visit, saved to IndexedDB as a
  // backup. Low bitrate keeps an hour of speech around 15 MB.
  private backupRecorder: MediaRecorder | null = null;
  private backupWrites: Promise<void> = Promise.resolve();
  private logger: Logger;

  constructor(deps: { logger?: Logger } = {}) {
    this.logger = deps.logger ?? new Logger(this.constructor.name);
  }

  private encodeBlob(blob: Blob): Promise<{ base64: string; mime: string }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const mime = blob.type;
        const base64 = (reader.result as string).split(",")[1];
        if (base64 && mime) resolve({ base64, mime });
        reject(new Error("Failed to convert blob to base64"));
      };
      reader.readAsDataURL(blob);
    });
  }

  startByteStream() {
    if (!this.stream) throw new Error("No active media stream");
    if (this.byteStream) return this.byteStream;

    this.byteStream = new ReadableStream<Float32Array>({
      start: (controller) => {
        const audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(this.stream!);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(audioCtx.destination);
        // how do i enqueue chunks of audio data into the controller?
        processor.onaudioprocess = (e) => {
          const inputData = e.inputBuffer.getChannelData(0);
          controller.enqueue(new Float32Array(inputData));
        };
      },
      cancel: () => {
        this.logger.info("Byte stream cancelled");
        this.logger.info("To stop recording, call stopRecording()");
      },
    });

    return this.byteStream;
  }

  stopByteStream() {
    if (this.byteStream) {
      this.logger.info("Stopping byte stream");
      this.byteStream = null;
    } else {
      this.logger.info("No active byte stream to stop");
    }
  }

  async startRecording(): Promise<void> {
    this.logger.info("Starting audio recording");

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    this.isRecording = true;
    this.accumulatedChunks = [];
    this.mimeType = recordingMimeType();
    await this.startBackup(this.stream);
    this.startListeners.forEach((callback) => callback());

    // Start the first 5-second recording session
    this.startRecordingSession();
  }

  // Best effort: a failing backup (private mode, storage full) must never
  // stop the visit from being recorded and transcribed live.
  private async startBackup(stream: MediaStream) {
    this.backupWrites = clearAudioBackup().catch(() => {
      this.logger.warn("Could not clear the previous audio backup");
    });
    await this.backupWrites;
    try {
      const recorder = new MediaRecorder(stream, {
        mimeType: this.mimeType,
        audioBitsPerSecond: 32_000,
      });
      recorder.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0) return;
        this.backupWrites = this.backupWrites
          .then(() => appendAudioBackup(event.data))
          .catch(() => this.logger.warn("Could not save audio backup chunk"));
      };
      recorder.start(10_000);
      this.backupRecorder = recorder;
    } catch {
      this.logger.warn("Audio backup unavailable");
      this.backupRecorder = null;
    }
  }

  private async stopBackup() {
    const recorder = this.backupRecorder;
    this.backupRecorder = null;
    if (recorder && recorder.state !== "inactive") {
      const stopped = new Promise<void>((resolve) => {
        recorder.addEventListener("stop", () => resolve(), { once: true });
      });
      recorder.stop();
      await stopped;
    }
    await this.backupWrites;
  }

  private startRecordingSession(): void {
    if (!this.stream || !this.isRecording) return;

    this.recorder = new MediaRecorder(this.stream, {
      mimeType: this.mimeType,
    });

    this.logger.debug(
      "MediaRecorder started with mimeType:",
      this.recorder.mimeType,
    );

    // We need ondataavailable to get the blob, but we'll only process it on stop
    this.recorder.ondataavailable = (event) => {
      this.logger.debug("Data available from recorder", {
        bytes: event.data.size,
      });
      if (event.data && event.data.size > 0) {
        // Store the blob for processing when recording stops
        this.accumulatedChunks = [event.data];
      } else {
        this.logger.debug("Received empty data chunk from recorder");
      }
    };

    this.recorder.onstop = async () => {
      this.logger.info("Recorder stopped");
      if (this.accumulatedChunks.length > 0) {
        // Create a complete audio file from the accumulated chunks
        const completeBlob = new Blob([...this.accumulatedChunks], {
          type: this.accumulatedChunks[0].type || this.mimeType,
        });
        this.accumulatedChunks = [];
        this.pendingSend = this.sendChunk(completeBlob);
        await this.pendingSend;
      }
      this.flushResolve?.();
      this.flushResolve = null;

      // Always restart for the next 5-second chunk (even when paused)
      if (this.isRecording && this.stream) {
        setTimeout(() => {
          this.startRecordingSession();
        }, 50);
      }
    };

    this.recorder.onpause = () => {
      this.logger.info("Recorder paused");
      this.pauseListeners.forEach((callback) => callback());
    };

    this.recorder.onresume = () => {
      this.logger.info("Recorder resumed");
      this.resumeListeners.forEach((callback) => callback());
    };

    // Start recording for exactly 5 seconds
    this.recorder.start();

    // Stop after 5 seconds to create a complete WebM file
    this.stopTimer = setTimeout(() => {
      this.logger.info("5 seconds elapsed, stopping recorder");
      if (this.recorder && this.recorder.state === "recording") {
        this.recorder.stop();
      } else {
        this.logger.debug(
          "Recorder not in 'recording' state, current state:",
          this.recorder?.state,
        );
      }
    }, this.timeSlice);
  }

  private async sendChunk(chunk: Blob): Promise<void> {
    this.logger.info("Sending audio chunk of size:", chunk.size);
    try {
      const { base64, mime } = await this.encodeBlob(chunk);
      this.logger.info("Encoded audio chunk to base64, size:", base64.length);
      this.logger.info("Audio MIME type:", mime);
      this.logger.info(
        `Serving chunk to ${this.chunkListeners.size} listeners`,
      );
      // Send the individual 5-second WebM chunk
      this.chunkListeners.forEach((callback) => callback(base64, mime));
    } catch {
      this.logger.error("Failed to encode and send audio chunk");
    }
  }

  async pauseRecording(): Promise<void> {
    this.logger.info("Pausing audio recording");
    if (!this.isRecording || !this.recorder) {
      this.logger.warn("Cannot pause: Not currently recording");
      return;
    }

    if (this.backupRecorder?.state === "recording") this.backupRecorder.pause();
    if (this.recorder.state === "recording") {
      this.recorder.pause();
      // Clear the current timer since we're pausing
      if (this.stopTimer) {
        clearTimeout(this.stopTimer);
        this.stopTimer = null;
        this.logger.debug("Cleared stop timer due to pause");
      }
    } else {
      this.logger.debug(
        "Recorder not in 'recording' state, current state:",
        this.recorder.state,
      );
    }
  }

  async resumeRecording(): Promise<void> {
    this.logger.info("Resuming audio recording");
    if (!this.isRecording || !this.recorder) {
      this.logger.warn("Cannot resume: Not currently recording");
      return;
    }

    if (this.backupRecorder?.state === "paused") this.backupRecorder.resume();
    if (this.recorder.state === "paused") {
      this.recorder.resume();
      // Restart the timer for the remaining time in this session
      this.stopTimer = setTimeout(() => {
        this.logger.info("5 seconds elapsed, stopping recorder");
        if (this.recorder && this.recorder.state === "recording") {
          this.recorder.stop();
        } else {
          this.logger.debug(
            "Recorder not in 'recording' state, current state:",
            this.recorder?.state,
          );
        }
      }, this.timeSlice);
      this.logger.debug("Restarted stop timer after resume");
    } else {
      this.logger.debug(
        "Recorder not in 'paused' state, current state:",
        this.recorder.state,
      );
    }
  }

  async stopRecording(): Promise<Buffer> {
    this.logger.info("Stopping audio recording");
    this.isRecording = false;
    this.stopListeners.forEach((callback) => callback());

    // Clear the stop timer
    if (this.stopTimer) {
      this.logger.debug("Clearing stop timer");
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    // Wait for the last chunk to reach the listeners, so callers can end the
    // transcription only after the final seconds of audio were sent.
    if (this.recorder && this.recorder.state !== "inactive") {
      this.logger.debug("Stopping recorder");
      const flushed = new Promise<void>((resolve) => {
        this.flushResolve = resolve;
      });
      this.recorder.stop();
      await flushed;
    } else {
      this.logger.debug("No active recorder to stop");
    }
    await this.pendingSend;
    await this.stopBackup();

    if (this.stream) {
      this.logger.debug("Stopping all media tracks");
      this.stream.getTracks().forEach((track) => track.stop());
    } else {
      this.logger.debug("No active media stream to stop");
    }

    // Create a final blob from any remaining accumulated chunks
    this.logger.info("Creating final blob from accumulated chunks");
    this.blob = new Blob([...this.accumulatedChunks], {
      type: this.accumulatedChunks[0]?.type || this.mimeType || "audio/webm",
    });
    this.accumulatedChunks = [];
    this.recorder = null;
    this.stream = null;
    this.logger.debug(
      "Resetting accumulated chunks and recorder/stream references",
    );

    return this.getRecording();
  }

  private async blobToBuffer(blob: Blob): Promise<Buffer> {
    const arrayBuffer = await blob.arrayBuffer();
    // Convert ArrayBuffer to Buffer-like object for browser compatibility
    return new Uint8Array(arrayBuffer) as any;
  }

  async getRecording(): Promise<Buffer> {
    if (this.blob) return this.blobToBuffer(this.blob);
    throw new Error("No recording available");
  }

  onRecordedChunk(callback: (chunk: string, mime: string) => void): () => void {
    this.logger.debug("Registering chunk listener");
    this.chunkListeners.add(callback);
    return () => {
      this.chunkListeners.delete(callback);
    };
  }

  onRecordingStart(callback: () => void): () => void {
    this.logger.debug("Registering recording start listener");
    this.startListeners.add(callback);
    return () => {
      this.startListeners.delete(callback);
    };
  }

  onRecordingStop(callback: () => void): () => void {
    this.logger.debug("Registering recording stop listener");
    this.stopListeners.add(callback);
    return () => {
      this.stopListeners.delete(callback);
    };
  }

  onRecordingPause(callback: () => void): () => void {
    this.logger.debug("Registering recording pause listener");
    this.pauseListeners.add(callback);
    return () => {
      this.pauseListeners.delete(callback);
    };
  }

  onRecordingResume(callback: () => void): () => void {
    this.logger.debug("Registering recording resume listener");
    this.resumeListeners.add(callback);
    return () => {
      this.resumeListeners.delete(callback);
    };
  }
}
