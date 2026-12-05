import type { IReportProcessor, ReportData } from "shared-types";

export class ReportProcessor implements IReportProcessor {
  async createPdf(_: ReportData): Promise<Uint8Array> {
    console.warn("PDF generation not supported yet, returning dummy data");
    return new Uint8Array(100).fill(0);
  }
}
