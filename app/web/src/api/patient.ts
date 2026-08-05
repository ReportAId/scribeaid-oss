import type { Api } from "shared-types";
import { patientService } from "shared-browser";

export const patient: Pick<
  Api,
  | "getPatient"
  | "getPatients"
  | "getAllPatients"
  | "getPatientByEmail"
  | "getPatientByFiscalCode"
  | "getPatientSummary"
  | "createPatient"
> = {
  getPatient: patientService.getPatient.bind(patientService),
  getPatients: patientService.getPatients.bind(patientService),
  getAllPatients: patientService.getAllPatients.bind(patientService),
  getPatientByEmail: patientService.getPatientByEmail.bind(patientService),
  getPatientByFiscalCode:
    patientService.getPatientByFiscalCode.bind(patientService),
  getPatientSummary: patientService.getPatientSummary.bind(patientService),
  createPatient: patientService.createPatient.bind(patientService),
};
