import { TranscriptionService } from "shared-services";
import { TranscriptionProvider } from "./provider";
import { TranscriptionProcessor } from "./processor";

export const transcriptionService = new TranscriptionService({
  provider: new TranscriptionProvider(),
  processor: new TranscriptionProcessor(),
});
