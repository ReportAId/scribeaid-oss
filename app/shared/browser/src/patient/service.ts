import { PatientService } from "shared-services";
import { PatientRepository } from "./repository";
import { PatientProcessor } from "./processor";

export const patientService = new PatientService({
  repository: new PatientRepository(),
  processor: new PatientProcessor(),
});
