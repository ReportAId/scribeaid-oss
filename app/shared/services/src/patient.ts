import type {
  IPatientProcessor,
  IPatientRepository,
  IPatientService,
  PatientSummaryData,
} from "shared-types";

export class PatientService implements IPatientService {
  private repository: IPatientRepository;
  private processor: IPatientProcessor;

  constructor(deps: {
    repository: IPatientRepository;
    processor: IPatientProcessor;
  }) {
    this.repository = deps.repository;
    this.processor = deps.processor;
  }

  injectDeps(deps: {
    repository?: IPatientRepository;
    processor?: IPatientProcessor;
  }) {
    if (deps.repository) this.repository = deps.repository;
    if (deps.processor) this.processor = deps.processor;
  }

  createPatient(input: {
    email: string;
    fiscalCode?: string | null;
    name: string;
    surname: string;
    sex: string;
    birthDate: string;
    birthPlace: string;
  }) {
    return this.repository.create(input);
  }

  async getPatients(docId: string) {
    return await this.repository.getAllByDoctorId(docId);
  }

  async getAllPatients() {
    return await this.repository.getAll();
  }

  async getPatient(patientId: string) {
    return await this.repository.getById(patientId);
  }

  async getPatientByEmail(email: string) {
    return await this.repository.getByEmail(email);
  }

  async getPatientByFiscalCode(fiscalCode: string) {
    return await this.repository.getByFiscalCode(fiscalCode);
  }

  async updatePatientSummaryAndPathologies(
    patientId: string,
    patientSummary: PatientSummaryData,
  ) {
    return await this.repository.updatePatientSummaryAndPathologies(
      patientId,
      patientSummary,
    );
  }

  /** The stored summary, or one generated from `reports`; `fresh` always regenerates. */
  async getPatientSummary(
    patientId: string,
    reports: any[],
    { fresh = false }: { fresh?: boolean } = {},
  ) {
    const patient = await this.repository.getById(patientId);
    if (!patient) throw new Error("Patient not found");
    if (!fresh && patient.summary && patient.pathologies) {
      return {
        summary: patient.summary,
        pathologies: patient.pathologies,
      };
    }
    return await this.processor.generateSummary({
      patient: fresh
        ? { ...patient, summary: null, pathologies: null }
        : patient,
      reports,
    });
  }
}
