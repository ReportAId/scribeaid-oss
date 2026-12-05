import type { IConfigRepository } from "shared-types";
import { ConfigService } from "shared-services";
import { ConfigRepository } from "./repository";
import { ServerConfigRepository } from "./server-repository";
import { chooseRepository } from "../storage";

export const configService = new ConfigService({
  repository: chooseRepository<IConfigRepository>(
    () => new ConfigRepository(),
    () => new ServerConfigRepository(),
  ),
});
