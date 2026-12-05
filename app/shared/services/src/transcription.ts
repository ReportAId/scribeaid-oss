import type {
  ITranscriptionProcessor,
  ITranscriptionProvider,
  ITranscriptionService,
} from "shared-types";

export class TranscriptionService implements ITranscriptionService {
  private accumulated: string = "";
  private provider: ITranscriptionProvider;
  private processor: ITranscriptionProcessor;
  private isTranscribing: boolean = false;
  private error: string | null = null;
  private unsubscribe: Array<() => void> = [];

  constructor(deps: {
    provider: ITranscriptionProvider;
    processor: ITranscriptionProcessor;
  }) {
    this.provider = deps.provider;
    this.processor = deps.processor;
  }

  injectDeps(deps: {
    provider?: ITranscriptionProvider;
    processor?: ITranscriptionProcessor;
  }) {
    if (deps.provider) this.provider = deps.provider;
    if (deps.processor) this.processor = deps.processor;
  }

  async sendAudioChunk(base64: string, mime: string) {
    this.provider.sendAudioChunk(base64, mime);
  }

  getTranscription(): string {
    return this.accumulated;
  }

  getStatus() {
    return { isTranscribing: this.isTranscribing, error: this.error };
  }

  async start() {
    this.isTranscribing = true;
    this.error = null;
    this.accumulated = "";
    // Register once per session: listeners left from earlier sessions would
    // append every chunk more than once.
    this.unsubscribe.forEach((unsub) => unsub());
    this.unsubscribe = [
      this.provider.onChunk((chunk) => {
        this.accumulated += chunk;
      }),
      this.provider.onError((err) => {
        this.error = err.message;
      }),
    ];
    return this.provider.init();
  }

  stop() {
    this.isTranscribing = false;
    return this.provider.stop();
  }

  getAccumulated() {
    return this.accumulated;
  }

  /**
   * Register a callback to be invoked when transcription starts.
   * @returns A function to unregister the callback.
   */
  onStart(callback: () => void): () => void {
    return this.provider.onStart(callback);
  }

  /**
   * Register a callback to be invoked on each transcription chunk.
   * @returns A function to unregister the callback.
   */
  onChunk(callback: (chunk: string) => void): () => void {
    return this.provider.onChunk(callback);
  }

  /**
   * Register a callback to be invoked on transcription errors.
   * @returns A function to unregister the callback.
   */
  onError(callback: (error: Error) => void): () => void {
    return this.provider.onError(callback);
  }

  /**
   * Register a callback to be invoked when transcription is complete.
   * @returns A function to unregister the callback.
   */
  onComplete(callback: (fullText: string) => void): () => void {
    return this.provider.onComplete(callback);
  }

  processTranscription(input: { transcription: string; doctorNotes: string }) {
    return this.processor.process({
      transcription: input.transcription,
      doctorNotes: input.doctorNotes,
    });
  }
}
