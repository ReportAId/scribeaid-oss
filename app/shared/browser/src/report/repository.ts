import type {
  IReportRepository,
  ReportData,
  ReportSection,
} from "shared-types";
import { VisitRepository } from "../visit/repository";

export class ReportRepository implements IReportRepository {
  private storageKeys = {
    reports: "reportsList",
  };

  async create(input: {
    visitId: string;
    content: string;
    sections: ReportSection[];
    templateId: string;
  }): Promise<ReportData> {
    const allReports = await this.loadAllReports();

    const report: ReportData = {
      id: crypto.randomUUID(),
      visitId: input.visitId,
      content: input.content,
      sections: input.sections,
      templateId: null,
      pdfUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    allReports.push(report);
    await this.saveAllReports(allReports);
    return report;
  }

  async getById(reportId: string): Promise<ReportData> {
    const allReports = await this.loadAllReports();
    const report = allReports.find((r) => r.id === reportId);
    if (!report) {
      throw new Error("Report not found");
    }
    return report;
  }

  async getByVisitId(visitId: string): Promise<ReportData> {
    const allReports = await this.loadAllReports();
    const report = allReports.find((r) => r.visitId === visitId);
    if (!report) {
      throw new Error("Report not found");
    }
    return report;
  }

  async updateSectionContent(
    reportId: string,
    sectionId: string,
    content: string,
  ) {
    // It's ok to mutate because loadAllReports returns a new array
    const allReports = await this.loadAllReports();

    // Find the report
    const reportIndex = allReports.findIndex((r) => r.id === reportId);
    if (reportIndex === -1) {
      throw new Error("Report not found");
    }
    const foundReport = allReports[reportIndex];

    // Find the section
    const sectionIndex = foundReport.sections.findIndex(
      (s) => s.id === sectionId,
    );
    if (sectionIndex === -1) {
      throw new Error("Section not found");
    }

    // Mutate report
    foundReport.sections[sectionIndex].content = content;
    foundReport.updatedAt = new Date().toISOString();
    foundReport.content = JSON.stringify({
      sections: foundReport.sections,
    });

    // Update the report in allReports
    await this.saveAllReports(allReports);
    return foundReport;
  }

  async savePdfBuffer(reportId: string, pdfBuffer: Buffer): Promise<string> {
    const allReports = await this.loadAllReports();
    const index = allReports.findIndex((r) => r.id === reportId);
    if (index === -1) throw new Error("Report not found");

    // Create object URL from PDF buffer (similar to audio repository)
    const uint8Array = new Uint8Array(pdfBuffer);
    const blob = new Blob([uint8Array], { type: "application/pdf" });

    const url = URL.createObjectURL(blob);

    // Clean up old URL if it exists
    if (allReports[index].pdfUrl) {
      URL.revokeObjectURL(allReports[index].pdfUrl);
    }

    allReports[index] = {
      ...allReports[index],
      pdfUrl: url,
      updatedAt: new Date().toISOString(),
    };

    await this.saveAllReports(allReports); // Save immediately to avoid data loss

    return url;
  }

  async getPdfBuffer(reportId: string): Promise<Buffer | null> {
    const report = await this.getById(reportId);
    if (!report || !report.pdfUrl) return null;

    try {
      const response = await fetch(report.pdfUrl);
      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      console.error("Error fetching PDF buffer:", error);
      return null;
    }
  }

  async deletePdf(reportId: string): Promise<void> {
    const allReports = await this.loadAllReports();
    const index = allReports.findIndex((r) => r.id === reportId);
    if (index === -1) return;

    if (allReports[index].pdfUrl) {
      URL.revokeObjectURL(allReports[index].pdfUrl);
      allReports[index] = {
        ...allReports[index],
        pdfUrl: null,
        updatedAt: new Date().toISOString(),
      };
      await this.saveAllReports(allReports);
    }
  }

  private async loadAllReports(): Promise<ReportData[]> {
    try {
      const raw = localStorage.getItem(this.storageKeys.reports);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      } else {
        console.warn(
          "Unexpected value in localStorage for reportsList – resetting to []",
        );
        return [];
      }
    } catch (e) {
      console.error("Error parsing reportsList from localStorage:", e);
      return [];
    }
  }

  private async saveAllReports(reports: ReportData[]): Promise<void> {
    try {
      localStorage.setItem(this.storageKeys.reports, JSON.stringify(reports));
    } catch (e) {
      console.error("Error saving reportsList to localStorage:", e);
      throw e;
    }
  }

  async getAll(): Promise<ReportData[]> {
    return await this.loadAllReports();
  }
}
