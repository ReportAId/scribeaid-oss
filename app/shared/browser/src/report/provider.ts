import {
  IReportProvider,
  ReportSection,
  TemplateSection,
  VisitCheck,
} from "shared-types";
import { resolveApiBaseUrl } from "../backend-url";

export class NotMedicalContentError extends Error {
  constructor(public readonly detail: string) {
    super(detail);
    this.name = "NotMedicalContentError";
  }
}

/** The server could not write the report; `message` is shown to the doctor. */
export class ReportGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportGenerationError";
  }
}

/** The check was uncertain or failed: the doctor may confirm and go on. */
export class VisitCheckWarningError extends Error {
  constructor(public readonly visitCheck: VisitCheck) {
    super(visitCheck.reason);
    this.name = "VisitCheckWarningError";
  }
}

export class ReportProvider implements IReportProvider {
  private backendUrl(endpoint: `/${string}`) {
    return resolveApiBaseUrl() + endpoint;
  }

  async generateReport(input: {
    transcription: string;
    doctorNotes?: string;
    templateSections: TemplateSection[];
    confirmed?: boolean;
  }): Promise<{
    content: string;
    sections: ReportSection[];
    visitCheck?: VisitCheck;
  }> {
    const response = await fetch(this.backendUrl("/report/generate"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transcriptionText: input.transcription,
        doctorNotes: input.doctorNotes,
        customTemplate: input.templateSections,
        confirmed: input.confirmed ?? false,
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      if (typeof body?.detail === "string") {
        throw new ReportGenerationError(body.detail);
      }
      throw new Error(`Failed to generate report: ${response.statusText}`);
    }
    const data = await response.json();

    const visitCheck: VisitCheck | undefined = data.visit_check;
    if (data.is_medical === false || visitCheck?.verdict === "not_visit") {
      throw new NotMedicalContentError(
        visitCheck?.reason ||
          data.message ||
          "La trascrizione non contiene contenuto medico.",
      );
    }
    if (
      visitCheck?.verdict === "uncertain" ||
      visitCheck?.verdict === "check_failed"
    ) {
      throw new VisitCheckWarningError(visitCheck);
    }

    return toGeneratedReport(data, visitCheck);
  }
}

/** Maps the backend's `{ report, sections }` to the app's `{ content, sections }`. */
function toGeneratedReport(
  data: { report?: unknown; sections?: unknown },
  visitCheck: VisitCheck | undefined,
) {
  if (!Array.isArray(data.sections)) {
    throw new Error("Unexpected report response: sections is not a list");
  }
  return {
    content: typeof data.report === "string" ? data.report : "",
    sections: data.sections as ReportSection[],
    visitCheck,
  };
}
