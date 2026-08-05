import { ConfigService } from "shared-services";
import { ConfigRepository } from "./repository";

export const configService = new ConfigService({
  repository: new ConfigRepository(),
});
