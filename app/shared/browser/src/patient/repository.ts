import {
  IPatientRepository,
  PatientData,
  PatientSummaryData,
} from "shared-types";
import { Logger } from "../logger";

export class PatientRepository implements IPatientRepository {
  private readonly storageKey = "patientsList";
  private logger: Logger;

  constructor(deps: { logger?: Logger } = {}) {
    this.logger = deps.logger ?? new Logger(this.constructor.name);
  }

  private async loadAllPatients(): Promise<PatientData[]> {
    this.logger.info("Loading patients from localStorage");
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      } else {
        this.logger.warn(
          "Unexpected value in localStorage for patientsList – resetting to []",
        );
        return [];
      }
    } catch {
      this.logger.error("Error parsing patientsList from localStorage");
      return [];
    }
  }

  private async saveAllPatients(patients: PatientData[]): Promise<void> {
    this.logger.info("Saving patients to localStorage", {
      patientCount: patients.length,
    });
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(patients));
      this.logger.info("Save complete");
    } catch (error) {
      this.logger.error("Error saving patientsList to localStorage");
      throw error;
    }
  }

  async create(input: {
    doctorId: string;
    email: string;
    fiscalCode?: string | null;
    name: string;
    surname: string;
    birthDate: string;
    birthPlace: string;
    sex: string;
  }): Promise<PatientData> {
    const all = await this.loadAllPatients();
    const newPatient: PatientData = {
      ...input,
      fiscalCode: input.fiscalCode ?? null,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      summary: null,
      pathologies: null,
    };
    this.logger.info("Creating new patient");
    all.push(newPatient);
    await this.saveAllPatients(all);
    return newPatient;
  }

  async updatePatientSummaryAndPathologies(
    patientId: string,
    patientSummary: PatientSummaryData,
  ): Promise<PatientData> {
    this.logger.info("Updating patient summary and pathologies");
    const all = await this.loadAllPatients();
    const idx = all.findIndex((p) => p.id === patientId);
    if (idx === -1) {
      throw new Error("Patient not found");
    }
    const existing = all[idx];
    const updated: PatientData = {
      ...existing,
      summary: patientSummary.summary,
      pathologies: patientSummary.pathologies,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    await this.saveAllPatients(all);
    return updated;
  }

  async getById(patientId: string): Promise<PatientData | null> {
    const all = await this.loadAllPatients();
    return all.find((p) => p.id === patientId) ?? null;
  }

  async getByEmail(email: string): Promise<PatientData | null> {
    const all = await this.loadAllPatients();
    return all.find((p) => p.email === email) ?? null;
  }

  async getByFiscalCode(fiscalCode: string): Promise<PatientData | null> {
    const all = await this.loadAllPatients();
    return all.find((p) => p.fiscalCode === fiscalCode) ?? null;
  }

  async getAll(): Promise<PatientData[]> {
    const all = await this.loadAllPatients();
    this.logger.info("Retrieved all patients", { patientCount: all.length });
    return all;
  }

  async getAllByDoctorId(doctorId: string): Promise<PatientData[]> {
    const all = await this.loadAllPatients();
    const filtered = all.filter((p) => p.doctorId === doctorId);
    this.logger.info("Retrieved patients for doctor", {
      patientCount: filtered.length,
    });
    return filtered;
  }
}
