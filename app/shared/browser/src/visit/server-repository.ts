import type {
  IVisitRepository,
  VisitData,
  VisitListFilters,
} from "shared-types";
import { ServerPatientRepository } from "../patient/server-repository";
import { ServerReportRepository } from "../report/server-repository";
import { apiGetOrNull, apiList, apiRequest, isServerId } from "../server-api";
import { ServerTemplateRepository } from "../template/server-repository";
import { buildVisitList } from "./list";

/** Visits stored on the server (`/api/v1/visits`). */
export class ServerVisitRepository implements IVisitRepository {
  private patients = new ServerPatientRepository();
  private reports = new ServerReportRepository();
  private templates = new ServerTemplateRepository();

  async create(input: {
    doctorId: string;
    patientId: string;
    templateId: string;
  }): Promise<VisitData> {
    // The server records the signed-in user as the visit's doctor.
    return apiRequest<VisitData>("POST", "/visits", {
      body: { patientId: input.patientId, templateId: input.templateId },
    });
  }

  async getById(visitId: string): Promise<VisitData> {
    const visit = isServerId(visitId)
      ? await apiGetOrNull<VisitData>(`/visits/${visitId}`)
      : null;
    if (!visit) throw new Error(`Visit with ID ${visitId} not found`);
    return visit;
  }

  async getAll(doctorId: string): Promise<VisitData[]> {
    if (!isServerId(doctorId)) return [];
    return apiList<VisitData>("/visits", { doctorId });
  }

  async getAllByPatientId(patientId: string): Promise<VisitData[]> {
    if (!isServerId(patientId)) return [];
    return apiList<VisitData>("/visits", { patientId });
  }

  async list(doctorId: string, filters?: VisitListFilters) {
    const [visits, patients, reports, templates] = await Promise.all([
      this.getAll(doctorId),
      this.patients.getAll(),
      this.reports.getAll(),
      this.templates.getAll(),
    ]);
    return buildVisitList({ visits, patients, reports, templates }, filters);
  }

  async updateTemplate(visitId: string): Promise<VisitData> {
    // Unused by the app; kept for the interface. Visit guidelines are not stored.
    return this.getById(visitId);
  }

  async addTranscriptToVisit(
    visitId: string,
    recordingUrl: string | null,
    transcript: string,
  ): Promise<VisitData> {
    return this.update(visitId, { recordingUrl, transcription: transcript });
  }

  async addReportToVisit(visitId: string): Promise<VisitData> {
    // Creating the report already linked it to the visit.
    return this.getById(visitId);
  }

  async updateVisitNotes(visitId: string, notes: string): Promise<VisitData> {
    return this.update(visitId, { notes });
  }

  private update(visitId: string, body: Record<string, unknown>) {
    return apiRequest<VisitData>("PATCH", `/visits/${visitId}`, { body });
  }
}
