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
    if (!email.trim()) return null;
    const [patient] = await apiList<PatientData>("/patients", { email });
    return patient ?? null;
  }

  async getByFiscalCode(fiscalCode: string): Promise<PatientData | null> {
    if (!fiscalCode.trim()) return null;
    const [patient] = await apiList<PatientData>("/patients", { fiscalCode });
    return patient ?? null;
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
