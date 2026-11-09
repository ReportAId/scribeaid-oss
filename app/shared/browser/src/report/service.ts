import type { IReportRepository } from "shared-types";
import { ReportService } from "shared-services";
import { ReportRepository } from "./repository";
import { ServerReportRepository } from "./server-repository";
import { chooseRepository } from "../storage";
import { ReportProcessor } from "./processor";
import { ReportProvider } from "./provider";

export const reportService = new ReportService({
  repository: chooseRepository<IReportRepository>(
    () => new ReportRepository(),
    () => new ServerReportRepository(),
  ),
  processor: new ReportProcessor(),
  provider: new ReportProvider(),
  visitService: null!,
  patientService: null!,
  templateService: null!,
});
