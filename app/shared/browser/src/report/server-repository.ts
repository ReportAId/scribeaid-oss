import type { IReportRepository, ReportData } from "shared-types";
import { apiGetOrNull, apiList, apiRequest, isServerId } from "../server-api";

type StoredReport = Omit<ReportData, "pdfUrl">;

// PDFs are generated on demand in the browser, never stored.
const withPdf = (report: StoredReport): ReportData => ({
  ...report,
  pdfUrl: null,
});

/** Reports stored on the server (`/api/v1/reports`), one per visit. */
export class ServerReportRepository implements IReportRepository {
  async create(input: {
    visitId: string;
    content: string;
    sections: ReportData["sections"];
    templateId: string;
  }): Promise<ReportData> {
    return withPdf(
      await apiRequest<StoredReport>("POST", "/reports", { body: input }),
    );
  }

  async getAll(): Promise<ReportData[]> {
    return (await apiList<StoredReport>("/reports")).map(withPdf);
  }

  async getById(reportId: string): Promise<ReportData> {
    const report = isServerId(reportId)
      ? await apiGetOrNull<StoredReport>(`/reports/${reportId}`)
      : null;
    if (!report) throw new Error("Report not found");
    return withPdf(report);
  }

  async getByVisitId(visitId: string): Promise<ReportData> {
    const [report] = isServerId(visitId)
      ? await apiList<StoredReport>("/reports", { visitId })
      : [];
    if (!report) throw new Error("Report not found");
    return withPdf(report);
  }

  async updateSectionContent(
    reportId: string,
    sectionId: string,
    content: string,
  ): Promise<ReportData> {
    return withPdf(
      await apiRequest<StoredReport>(
        "PUT",
        `/reports/${reportId}/sections/${encodeURIComponent(sectionId)}`,
        { body: { content } },
      ),
    );
  }
}
