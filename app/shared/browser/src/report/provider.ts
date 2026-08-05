import { IReportProvider, ReportSection, TemplateSection } from "shared-types";

export class NotMedicalContentError extends Error {
  constructor(public readonly detail: string) {
    super(detail);
    this.name = "NotMedicalContentError";
  }
}

export class ReportProvider implements IReportProvider {
  private backendUrl(endpoint: `/${string}`) {
    return __API_URL__ + endpoint;
  }

  async generateReport(input: {
    transcription: string;
    doctorNotes?: string;
    templateSections: TemplateSection[];
  }): Promise<{
    content: string;
    sections: ReportSection[];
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
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to generate report: ${response.statusText}`);
    }
    const data = await response.json();

    if (data.is_medical === false) {
      throw new NotMedicalContentError(
        data.message ?? "La trascrizione non contiene contenuto medico.",
      );
    }

    return data;
  }
}
