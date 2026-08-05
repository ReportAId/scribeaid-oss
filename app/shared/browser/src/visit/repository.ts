import type {
  IVisitRepository,
  VisitData,
  VisitListData,
  VisitListFilters,
} from "shared-types";
import { PatientRepository } from "../patient/repository";
import { ReportRepository } from "../report/repository";
import { TemplateRepository } from "../template/repository";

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
    console.log("Creating new visit:", newVisit);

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
    const [allVisits, allPatients, allReports, allTemplates] =
      await Promise.all([
        this.getAll(doctorId),
        this.patientRepository.getAll(),
        this.reportRepository.getAll(),
        this.templateRepository.getAll(),
      ]);

    const getPatientInfo = (
      patientId: string,
    ): VisitListData[number]["patientInfo"] => {
      const patient = allPatients.find((p) => p.id === patientId);
      if (!patient) throw new Error(`Patient with ID ${patientId} not found`);
      return {
        id: patient.id,
        firstName: patient.name,
        lastName: patient.surname,
        email: patient.email,
        fiscalCode: patient.fiscalCode ?? null,
      };
    };

    const getReportInfo = (
      visitId: string,
    ): VisitListData[number]["reportInfo"] => {
      const report = allReports.find((r) => r.visitId === visitId);
      if (report) {
        return {
          id: report.id,
        };
      }
    };

    const getTemplateInfo = (
      templateId: string,
    ): VisitListData[number]["templateInfo"] => {
      const template = allTemplates.find((t) => t.id === templateId);
      if (!template) {
        throw new Error(`Template with ID ${templateId} not found`);
      }
      return {
        id: template.id,
        name: template.name,
      };
    };

    const result: VisitListData = allVisits.map((visit) => ({
      id: visit.id,
      createdAt: visit.createdAt,
      updatedAt: visit.updatedAt,
      patientInfo: getPatientInfo(visit.patientId),
      templateInfo: getTemplateInfo(visit.templateId),
      reportInfo: getReportInfo(visit.id),
    }));

    if (!filters) {
      console.log("No filters applied, returning all visits");
      return result;
    }

    const matchesTemplateId = (
      data: VisitListData[number],
      filters: VisitListFilters,
    ) => {
      if (!filters.templateId) return true;
      return data.templateInfo.id === filters.templateId;
    };

    const matchesDateRange = (
      data: VisitListData[number],
      filters: VisitListFilters,
    ) => {
      const visitDate = new Date(data.createdAt);
      const { dateFrom: from, dateTo: to } = filters;
      if (from) {
        const fromDate = new Date(from);
        if (visitDate < fromDate) return false;
      }
      if (to) {
        const toDate = new Date(to);
        if (visitDate > toDate) return false;
      }
      return true;
    };

    const matchesSearch = (
      data: VisitListData[number],
      filters: VisitListFilters,
    ) => {
      if (!filters?.search) return true;
      const lowerSearch = filters.search.toLowerCase();
      const { firstName, lastName, email, fiscalCode } = data.patientInfo;
      return (
        firstName.toLowerCase().includes(lowerSearch) ||
        lastName.toLowerCase().includes(lowerSearch) ||
        email.toLowerCase().includes(lowerSearch) ||
        (fiscalCode?.toLowerCase().includes(lowerSearch) ?? false)
      );
    };

    const filtered = result.filter((visit) => {
      return (
        matchesDateRange(visit, filters) &&
        matchesTemplateId(visit, filters) &&
        matchesSearch(visit, filters)
      );
    });

    return filtered;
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
    } catch (e) {
      console.error("Error parsing visitsList from localStorage:", e);
      return [];
    }
  }

  private async saveAllVisits(visits: VisitData[]): Promise<void> {
    try {
      localStorage.setItem(this.storageKeys.visits, JSON.stringify(visits));
    } catch (e) {
      console.error("Error saving visitsList to localStorage:", e);
      throw e;
    }
  }
}
