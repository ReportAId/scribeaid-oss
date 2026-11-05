import type {
  IReportProcessor,
  IReportProvider,
  ReportData,
} from "shared-types";
import { resolveApiBaseUrl } from "../backend-url";

export class ReportProcessor implements IReportProcessor {
  async createPdf(_: ReportData): Promise<Uint8Array> {
    console.warn("PDF generation not supported yet, returning dummy data");
    return new Uint8Array(100).fill(0);
  }
}

export class ReportProvider implements IReportProvider {
  private backendUrl(endpoint: `/${string}`) {
    return resolveApiBaseUrl() + endpoint;
  }

  async generateReport(input: { transcription: string; doctorNotes?: string }) {
    const response = await fetch(this.backendUrl("/report/generate"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transcriptionText: input.transcription,
        doctorNotes: input.doctorNotes,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to generate report: ${response.statusText}`);
    }
    const { report, sections } = await response.json();
    return { content: report, sections };
  }
}
