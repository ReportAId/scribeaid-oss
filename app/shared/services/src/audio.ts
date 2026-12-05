import type {
  IAudioProcessor,
  IAudioProvider,
  IAudioRepository,
  IAudioService,
  AudioData,
} from "shared-types";

export class AudioService implements IAudioService {
  private repository: IAudioRepository;
  private processor: IAudioProcessor;
  private provider: IAudioProvider;

  constructor(deps: {
    repository: IAudioRepository;
    processor: IAudioProcessor;
    provider: IAudioProvider;
  }) {
    this.repository = deps.repository;
    this.processor = deps.processor;
    this.provider = deps.provider;
  }

  startByteStream() {
    return this.provider.startByteStream();
  }

  stopByteStream() {
    return this.provider.stopByteStream();
  }

  onRecordedChunk(callback: (chunk: string, mime: string) => void): () => void {
    return this.provider.onRecordedChunk(callback);
  }

  onRecordingStart(callback: () => void): () => void {
    return this.provider.onRecordingStart(callback);
  }

  onRecordingStop(callback: () => void): () => void {
    return this.provider.onRecordingStop(callback);
  }

  onRecordingPause(callback: () => void): () => void {
    return this.provider.onRecordingPause(callback);
  }

  onRecordingResume(callback: () => void): () => void {
    return this.provider.onRecordingResume(callback);
  }

  injectDeps(deps: {
    repository?: IAudioRepository;
    processor?: IAudioProcessor;
    provider?: IAudioProvider;
  }) {
    if (deps.repository) this.repository = deps.repository;
    if (deps.processor) this.processor = deps.processor;
    if (deps.provider) this.provider = deps.provider;
  }

  startRecording() {
    return this.provider.startRecording();
  }

  stopRecording() {
    return this.provider.stopRecording();
  }

  pauseRecording() {
    return this.provider.pauseRecording();
  }

  resumeRecording() {
    return this.provider.resumeRecording();
  }

  saveRecording(buffer: Buffer): Promise<string> {
    return this.repository.saveToFile(buffer);
  }

  getRecording(filePath?: string) {
    if (filePath) return this.repository.getFromFile(filePath);
    return this.provider.getRecording();
  }

  deleteRecording(filePath: string) {
    return this.repository.deleteFile(filePath);
  }

  processAudio(input: { audio: AudioData; visitId?: string }): Promise<string> {
    const notes = ""; // TODO: Fetch notes based on visitId if needed
    return this.processor.processAudio({
      audio: input.audio,
      notes,
    });
  }
}
