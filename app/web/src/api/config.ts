import { configService } from "shared-browser";
import type { Api } from "shared-types";

export const config: Pick<
  Api,
  "setAppConfig" | "getAppConfig" | "resetAppConfig"
> = {
  setAppConfig: configService.setAppConfig.bind(configService),
  getAppConfig: configService.getAppConfig.bind(configService),
  resetAppConfig: configService.resetAppConfig.bind(configService),
};
