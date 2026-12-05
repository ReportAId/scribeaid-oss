import type {
  IPatientRepository,
  PatientData,
  PatientSummaryData,
} from "shared-types";
import { apiGetOrNull, apiList, apiRequest, isServerId } from "../server-api";

/** Patients stored on the server (`/api/v1/patients`). */
export class ServerPatientRepository implements IPatientRepository {
  async create(input: {
    email: string;
    fiscalCode?: string | null;
    name: string;
    surname: string;
    sex: string;
    birthDate: string;
    birthPlace: string;
  }): Promise<PatientData> {
    return apiRequest<PatientData>("POST", "/patients", { body: input });
  }

  async getById(patientId: string): Promise<PatientData | null> {
    if (!isServerId(patientId)) return null;
    return apiGetOrNull<PatientData>(`/patients/${patientId}`);
  }

  async getByEmail(email: string): Promise<PatientData | null> {
    return this.findOne({ email });
  }

  async getByFiscalCode(fiscalCode: string): Promise<PatientData | null> {
    return this.findOne({ fiscalCode });
  }

  // Identifiers go in the request body, never in the URL (access logs).
  private async findOne(
    search: { email: string } | { fiscalCode: string },
  ): Promise<PatientData | null> {
    if (!Object.values(search)[0]?.trim()) return null;
    const { items } = await apiRequest<{ items: PatientData[] }>(
      "POST",
      "/patients/search",
      { body: search },
    );
    return items[0] ?? null;
  }

  async getAll(): Promise<PatientData[]> {
    return apiList<PatientData>("/patients");
  }

  async getAllByDoctorId(doctorId: string): Promise<PatientData[]> {
    if (!isServerId(doctorId)) return [];
    return apiList<PatientData>("/patients", { doctorId });
  }

  async updatePatientSummaryAndPathologies(
    patientId: string,
    patientSummary: PatientSummaryData,
  ): Promise<PatientData> {
    if (!isServerId(patientId)) throw new Error("Patient not found");
    return apiRequest<PatientData>("PATCH", `/patients/${patientId}`, {
      body: {
        summary: patientSummary.summary,
        pathologies: patientSummary.pathologies,
      },
    });
  }
}
