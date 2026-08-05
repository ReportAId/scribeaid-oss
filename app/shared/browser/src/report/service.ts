import { ReportService } from "shared-services";
import { ReportRepository } from "./repository";
import { ReportProcessor } from "./processor";
import { ReportProvider } from "./provider";

export const reportService = new ReportService({
  repository: new ReportRepository(),
  processor: new ReportProcessor(),
  provider: new ReportProvider(),
  visitService: null!,
  patientService: null!,
  templateService: null!,
});
