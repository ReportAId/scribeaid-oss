import { monitoringService } from "shared-browser";
import type { Api } from "shared-types";

export const monitoring: Pick<Api, "openMonitoring"> = {
  openMonitoring: monitoringService.open.bind(monitoringService),
};
