import { audioService } from "shared-browser";
import type { Api } from "shared-types";

export const audio: Pick<
  Api,
  | "startRecording"
  | "stopRecording"
  | "getRecording"
  | "saveRecording"
  | "pauseRecording"
  | "resumeRecording"
  | "deleteRecording"
  | "processAudio"
  | "onRecordedChunk"
  | "onRecordingStart"
  | "onRecordingStop"
  | "onRecordingPause"
  | "onRecordingResume"
  | "startRecordingByteStream"
  | "stopRecordingByteStream"
> = {
  startRecording: audioService.startRecording.bind(audioService),
  stopRecording: audioService.stopRecording.bind(audioService),
  getRecording: audioService.getRecording.bind(audioService),
  saveRecording: audioService.saveRecording.bind(audioService),
  pauseRecording: audioService.pauseRecording.bind(audioService),
  resumeRecording: audioService.resumeRecording.bind(audioService),
  deleteRecording: audioService.deleteRecording.bind(audioService),
  processAudio: audioService.processAudio.bind(audioService),
  onRecordedChunk: audioService.onRecordedChunk.bind(audioService),
  onRecordingStart: audioService.onRecordingStart.bind(audioService),
  onRecordingStop: audioService.onRecordingStop.bind(audioService),
  onRecordingPause: audioService.onRecordingPause.bind(audioService),
  onRecordingResume: audioService.onRecordingResume.bind(audioService),
  startRecordingByteStream: audioService.startByteStream.bind(audioService),
  stopRecordingByteStream: audioService.stopByteStream.bind(audioService),
};
