import { reportService } from "shared-browser";
import type { Api } from "shared-types";

export const report: Pick<
  Api,
  | "getReportById"
  | "getReportByVisitId"
  | "updateReportSection"
  | "getAllReports"
  | "getPdfReport"
  | "updateVisitAndCreateReport"
  | "refreshPatientSummary"
> = {
  getReportById: reportService.getReportById.bind(reportService),
  getReportByVisitId: reportService.getReportByVisitId.bind(reportService),
  getAllReports: reportService.getAllReports.bind(reportService),
  getPdfReport: reportService.getPdfReport.bind(reportService),
  updateReportSection: reportService.updateReportSection.bind(reportService),
  updateVisitAndCreateReport:
    reportService.updateVisitAndCreateReport.bind(reportService),
  refreshPatientSummary:
    reportService.refreshPatientSummary.bind(reportService),
};
