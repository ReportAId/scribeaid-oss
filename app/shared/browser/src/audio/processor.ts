import { AudioData, IAudioProcessor } from "shared-types";

export class AudioProcessor implements IAudioProcessor {
  processAudio(input: { audio: AudioData; notes: string }): Promise<string> {
    console.debug("[AudioProcessor] Processing audio with notes:", input.notes);
    console.debug("[AudioProcessor] Audio data type:", typeof input.audio);
    console.error(
      "[AudioProcessor] Method not implemented - this is a placeholder implementation",
    );
    throw new Error("Method not implemented.");
  }
}
