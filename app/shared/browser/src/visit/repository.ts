import type {
  IVisitRepository,
  VisitData,
  VisitListFilters,
} from "shared-types";
import { PatientRepository } from "../patient/repository";
import { ReportRepository } from "../report/repository";
import { TemplateRepository } from "../template/repository";
import { buildVisitList } from "./list";

export class VisitRepository implements IVisitRepository {
  private storageKeys = {
    visits: "visitsList",
  };
  private patientRepository = new PatientRepository();
  private reportRepository = new ReportRepository();
  private templateRepository = new TemplateRepository();

  async create(input: {
    doctorId: string;
    patientId: string;
    templateId: string;
  }): Promise<VisitData> {
    const allVisits = await this.loadAllVisits();

    const newVisit: VisitData = {
      id: crypto.randomUUID(),
      patientId: input.patientId,
      doctorId: input.doctorId,
      templateId: input.templateId,
      notes: null,
      recordingUrl: null,
      transcription: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    allVisits.push(newVisit);
    await this.saveAllVisits(allVisits);
    return newVisit;
  }

  async getById(visitId: string) {
    const allVisits = await this.loadAllVisits();
    const visit = allVisits.find((v) => v.id === visitId);
    if (!visit) throw new Error(`Visit with ID ${visitId} not found`);
    return visit;
  }

  async getAllByPatientId(patientId: string) {
    const allVisits = await this.loadAllVisits();
    return allVisits.filter((v) => v.patientId === patientId);
  }

  async list(doctorId: string, filters?: VisitListFilters) {
    const [visits, patients, reports, templates] = await Promise.all([
      this.getAll(doctorId),
      this.patientRepository.getAll(),
      this.reportRepository.getAll(),
      this.templateRepository.getAll(),
    ]);
    return buildVisitList({ visits, patients, reports, templates }, filters);
  }

  async getAll(doctorId: string) {
    const allVisits = await this.loadAllVisits();
    return allVisits.filter((v) => v.doctorId === doctorId);
  }

  async updateTemplate(visitId: string, content: string) {
    const allVisits = await this.loadAllVisits();
    const index = allVisits.findIndex((v) => v.id === visitId);
    if (index === -1) throw new Error(`Visit with ID ${visitId} not found`);

    const updatedVisit = {
      ...allVisits[index],
      guidelines: content,
      updatedAt: new Date().toISOString(),
    };
    allVisits[index] = updatedVisit;
    await this.saveAllVisits(allVisits);
    return updatedVisit;
  }

  async addTranscriptToVisit(
    visitId: string,
    recordingUrl: string | null,
    transcript: string,
  ) {
    const allVisits = await this.loadAllVisits();
    const index = allVisits.findIndex((v) => v.id === visitId);
    if (index === -1) throw new Error(`Visit with ID ${visitId} not found`);

    const updatedVisit = {
      ...allVisits[index],
      recordingUrl,
      transcription: transcript,
      updatedAt: new Date().toISOString(),
    };
    allVisits[index] = updatedVisit;
    await this.saveAllVisits(allVisits);
    return updatedVisit;
  }

  async addReportToVisit(visitId: string, reportId: string) {
    const allVisits = await this.loadAllVisits();
    const index = allVisits.findIndex((v) => v.id === visitId);
    if (index === -1) throw new Error(`Visit with ID ${visitId} not found`);

    const updatedVisit = {
      ...allVisits[index],
      reportId,
      updatedAt: new Date().toISOString(),
    };
    allVisits[index] = updatedVisit;
    await this.saveAllVisits(allVisits);
    return updatedVisit;
  }

  async updateVisitNotes(visitId: string, notes: string) {
    const allVisits = await this.loadAllVisits();
    const index = allVisits.findIndex((v) => v.id === visitId);
    if (index === -1) throw new Error(`Visit with ID ${visitId} not found`);

    const updatedVisit = {
      ...allVisits[index],
      notes,
      updatedAt: new Date().toISOString(),
    };
    allVisits[index] = updatedVisit;
    await this.saveAllVisits(allVisits);
    return updatedVisit;
  }

  private async loadAllVisits(): Promise<VisitData[]> {
    try {
      const raw = localStorage.getItem(this.storageKeys.visits);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      } else {
        console.warn(
          "Unexpected value in localStorage for visitsList – resetting to []",
        );
        return [];
      }
    } catch {
      console.error("Error parsing visitsList from localStorage");
      return [];
    }
  }

  private async saveAllVisits(visits: VisitData[]): Promise<void> {
    try {
      localStorage.setItem(this.storageKeys.visits, JSON.stringify(visits));
    } catch (error) {
      console.error("Error saving visitsList to localStorage");
      throw error;
    }
  }
}
