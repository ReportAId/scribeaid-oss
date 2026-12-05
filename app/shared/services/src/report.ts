import type {
  IPatientService,
  IReportProcessor,
  IReportProvider,
  IReportRepository,
  IReportService,
  ITemplateService,
  IVisitService,
  ReportPdfData,
} from "shared-types";

export class ReportService implements IReportService {
  private repository: IReportRepository;
  private provider: IReportProvider;
  private processor: IReportProcessor;
  private visitService: IVisitService;
  private patientService: IPatientService;
  private templateService: ITemplateService;

  constructor(deps: {
    repository: IReportRepository;
    visitService: IVisitService;
    patientService: IPatientService;
    processor: IReportProcessor;
    provider: IReportProvider;
    templateService: ITemplateService;
  }) {
    this.repository = deps.repository;
    this.processor = deps.processor;
    this.provider = deps.provider;
    this.visitService = deps.visitService;
    this.patientService = deps.patientService;
    this.templateService = deps.templateService;
  }

  injectDeps(deps: {
    repository?: IReportRepository;
    visitService?: IVisitService;
    processor?: IReportProcessor;
    patientService?: IPatientService;
    templateService?: ITemplateService;
  }) {
    if (deps.repository) this.repository = deps.repository;
    if (deps.visitService) this.visitService = deps.visitService;
    if (deps.processor) this.processor = deps.processor;
    if (deps.patientService) this.patientService = deps.patientService;
    if (deps.templateService) this.templateService = deps.templateService;
  }

  getReportById(reportId: string) {
    return this.repository.getById(reportId);
  }

  getReportByVisitId(visitId: string) {
    return this.repository.getByVisitId(visitId);
  }

  getAllReports() {
    return this.repository.getAll();
  }

  async getPdfReport(reportId: string): Promise<ReportPdfData> {
    const report = await this.repository.getById(reportId);
    if (!report) throw new Error(`Report with ID ${reportId} not found`);
    const pdf = await this.processor.createPdf(report);
    return pdf;
  }

  async updateVisitAndCreateReport({
    visitId,
    recordingUrl,
    transcription,
    confirmed,
  }: {
    visitId: string;
    recordingUrl: string | null;
    transcription: string;
    confirmed?: boolean;
  }) {
    if (!transcription.trim()) {
      throw new Error("Transcription cannot be empty");
    }

    // save transcription to the visit
    const visit = await this.visitService.addTranscriptToVisit(
      visitId,
      recordingUrl,
      transcription.trim(),
    );

    const template = await this.templateService.getTemplateById(
      visit.templateId,
    );
    const templateId = template.id;
    const templateSections = template.sections;

    // Extract doctor's notes from the visit if any
    let doctorNotes: string | undefined;
    if (visit.notes) {
      doctorNotes = visit.notes;
    }

    // Generate structured report if not provided
    const { content, sections, visitCheck } =
      await this.provider.generateReport({
        transcription,
        doctorNotes,
        templateSections,
        confirmed,
      });

    // create the report
    const createdReport = await this.repository.create({
      visitId,
      content,
      sections,
      templateId,
    });

    // Attach report ID to the visit
    await this.visitService.addReportToVisit(visitId, createdReport.id);

    // In the background: the doctor should not wait for it, and once the
    // report is saved a failing summary must not turn it into an error (a
    // retry would create a second report).
    void this.refreshPatientSummary(createdReport.id).catch((error) => {
      console.warn("Patient summary not updated:", error);
    });
    return { ...createdReport, visitCheck };
  }

  /**
   * Rebuild the patient's summary and conditions from their reports as saved
   * now, so they follow the doctor's corrections. The previous summary is not
   * an input, so a corrected mistake cannot survive through it.
   */
  async refreshPatientSummary(reportId: string) {
    const report = await this.repository.getById(reportId);
    if (!report) throw new Error(`Report with ID ${reportId} not found`);
    const visit = await this.visitService.getVisit(report.visitId);
    const patient = await this.patientService.getPatient(visit.patientId);

    if (!patient) {
      throw new Error(`Patient with ID ${visit.patientId} not found`);
    }

    const patientVisits = await this.visitService.getVisitsByPatientId(
      patient.id,
    );
    const allReports = await this.repository.getAll();
    const reports = allReports.filter((r) =>
      patientVisits.some((v) => v.id === r.visitId),
    );
    if (reports.length === 0) {
      throw new Error(`No reports found for patient with ID ${patient.id}`);
    }

    const patientSummary = await this.patientService.getPatientSummary(
      patient.id,
      reports,
      { fresh: true },
    );

    return await this.patientService.updatePatientSummaryAndPathologies(
      patient.id,
      patientSummary,
    );
  }

  updateReportSection(reportId: string, sectionId: string, content: string) {
    return this.repository.updateSectionContent(reportId, sectionId, content);
  }
}
