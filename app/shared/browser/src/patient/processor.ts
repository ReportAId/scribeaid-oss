import { IPatientProcessor, PatientData, ReportData } from "shared-types";
import z from "zod";
import { resolveApiBaseUrl } from "../backend-url";
import { Logger } from "../logger";

export class PatientProcessor implements IPatientProcessor {
  private schemas = {
    summary: z.object({
      summary: z.string(),
      primaryConditions: z.array(z.string()),
    }),
  };
  private logger: Logger;

  constructor(deps: { logger?: Logger } = {}) {
    this.logger = deps.logger ?? new Logger(this.constructor.name);
  }

  private backendUrl(endpoint: `/${string}`) {
    return resolveApiBaseUrl() + endpoint;
  }

  private reportContentToString(report: ReportData): string {
    let content = "";
    report.sections.forEach((section) => {
      content += section.title + "\n";
      content += section.content + "\n";
      content += "---\n";
    });
    return content;
  }

  async generateSummary(input: {
    patient: PatientData;
    reports: ReportData[];
  }): Promise<{ summary: string; pathologies: string[] }> {
    this.logger.info("Generating patient summary", {
      reportCount: input.reports.length,
    });

    const reports = input.reports.map((report) => ({
      date: report.createdAt,
      content: this.reportContentToString(report),
    }));

    const patient = {
      name: `${input.patient.name} ${input.patient.surname}`,
      dateOfBirth: input.patient.birthDate,
      summary: input.patient.summary ?? "-",
      pathologies: input.patient.pathologies
        ? input.patient.pathologies.join(", ")
        : "-",
    };

    const body = { patient, reports } satisfies {
      patient: {
        name: string;
        dateOfBirth: string;
        summary: string;
        pathologies: string;
      };
      reports: { date: string; content: string }[];
    };

    const res = await fetch(this.backendUrl("/patient/summary"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("Failed to generate patient summary");
    const data: unknown = await res.json();
    const parsed = this.schemas.summary.parse(data);
    this.logger.info("Patient summary generated", {
      pathologyCount: parsed.primaryConditions.length,
    });
    return {
      summary: parsed.summary,
      pathologies: parsed.primaryConditions,
    };
  }
}
