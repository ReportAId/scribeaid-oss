import { AudioService } from "shared-services";
import { AudioRepository } from "./repository";
import { AudioProcessor } from "./processor";
import { AudioProvider } from "./provider";

export const audioService = new AudioService({
  repository: new AudioRepository(),
  processor: new AudioProcessor(),
  provider: new AudioProvider(),
});
