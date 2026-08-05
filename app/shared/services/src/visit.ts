import type {
  IDoctorService,
  IPatientService,
  ITemplateService,
  IVisitRepository,
  IVisitService,
  TemplateData,
  VisitListFilters,
  VisitNotes,
} from "shared-types";
import { parseFiscalCode } from "shared-utils";

export class VisitService implements IVisitService {
  private repository: IVisitRepository;
  private doctorService: IDoctorService;
  private patientService: IPatientService;
  private templateService: ITemplateService;

  constructor(deps: {
    repository: IVisitRepository;
    patientService: IPatientService;
    templateService: ITemplateService;
    doctorService: IDoctorService;
  }) {
    this.repository = deps.repository;
    this.patientService = deps.patientService;
    this.templateService = deps.templateService;
    this.doctorService = deps.doctorService;
  }

  injectDeps(deps: {
    repository?: IVisitRepository;
    doctorService?: IDoctorService;
    patientService?: IPatientService;
    templateService?: ITemplateService;
  }) {
    if (deps.repository) this.repository = deps.repository;
    if (deps.patientService) this.patientService = deps.patientService;
    if (deps.templateService) this.templateService = deps.templateService;
    if (deps.doctorService) this.doctorService = deps.doctorService;
  }

  getVisit(visitId: string) {
    return this.repository.getById(visitId);
  }

  getAllVisits(doctorId: string) {
    return this.repository.getAll(doctorId);
  }

  getVisitsByPatientId(patientId: string) {
    return this.repository.getAllByPatientId(patientId);
  }

  async listVisits(filters: VisitListFilters = {}) {
    const doctor = await this.doctorService.getCurrentDoctor();
    return this.repository.list(doctor.id, filters);
  }

  async createVisit(input: {
    email: string;
    fiscalCode?: string | null;
    templateId?: string | null;
    firstName?: string;
    lastName?: string;
  }) {
    const doctor = await this.doctorService.getCurrentDoctor();

    let patient: Record<string, any> | null = null;
    try {
      patient = await this.patientService.getPatientByEmail(input.email);
    } catch (error) {
      console.error("Error fetching patient by email:", error);
    }

    if (patient === null) {
      // Creating a new patient if not found
      // If fiscal code is provided, parse it to extract data
      const fiscalCodeData = input.fiscalCode
        ? parseFiscalCode(input.fiscalCode)
        : null;

      patient = await this.patientService.createPatient({
        email: input.email,
        fiscalCode: input.fiscalCode ?? null,
        name: input.firstName || fiscalCodeData?.name || "",
        surname: input.lastName || fiscalCodeData?.surname || "",
        sex: fiscalCodeData?.sex || "",
        birthDate: fiscalCodeData?.birthDate || "",
        birthPlace: fiscalCodeData?.birthPlace || "",
      });
    }

    if (!patient?.id) {
      throw new Error("Failed to create or retrieve patient");
    }

    let template: TemplateData | undefined;
    if (input.templateId) {
      template = await this.templateService.getTemplateById(input.templateId);
    } else {
      const allTemplates = await this.templateService.getTemplates();
      template = allTemplates.find((t) => t.source === "default");
    }
    if (!template) {
      throw new Error("No template available to create visit");
    }

    const returning = await this.repository.create({
      doctorId: doctor.id,
      patientId: patient.id,
      templateId: template.id,
    });
    return returning;
  }

  addTranscriptToVisit(
    visitId: string,
    recordingUrl: string | null,
    transcript: string,
  ) {
    return this.repository.addTranscriptToVisit(
      visitId,
      recordingUrl,
      transcript,
    );
  }

  addReportToVisit(visitId: string, reportId: string) {
    return this.repository.addReportToVisit(visitId, reportId);
  }

  private stringifyNotes(notes: VisitNotes): string {
    return notes
      .map((note) => {
        return `# ${note.title}\n${note.content}`;
      })
      .join("\n\n");
  }

  updateVisitNotes(visitId: string, notes: VisitNotes) {
    return this.repository.updateVisitNotes(
      visitId,
      this.stringifyNotes(notes),
    );
  }
}
