import { transcriptionService } from "shared-browser";
import type { Api } from "shared-types";

export const transcription: Pick<
  Api,
  | "startTranscription"
  | "endTranscription"
  | "getTranscriptionStatus"
  | "onTranscriptionStart"
  | "onTranscriptionChunk"
  | "onTranscriptionComplete"
  | "onTranscriptionError"
  | "getAccumulatedTranscription"
  | "processTranscription"
  | "sendTranscriptionAudioChunk"
> = {
  startTranscription: transcriptionService.start.bind(transcriptionService),
  endTranscription: transcriptionService.stop.bind(transcriptionService),
  getTranscriptionStatus:
    transcriptionService.getStatus.bind(transcriptionService),
  onTranscriptionStart: transcriptionService.onStart.bind(transcriptionService),
  onTranscriptionChunk: transcriptionService.onChunk.bind(transcriptionService),
  onTranscriptionComplete:
    transcriptionService.onComplete.bind(transcriptionService),
  onTranscriptionError: transcriptionService.onError.bind(transcriptionService),
  getAccumulatedTranscription:
    transcriptionService.getAccumulated.bind(transcriptionService),
  processTranscription:
    transcriptionService.processTranscription.bind(transcriptionService),
  sendTranscriptionAudioChunk:
    transcriptionService.sendAudioChunk.bind(transcriptionService),
};
