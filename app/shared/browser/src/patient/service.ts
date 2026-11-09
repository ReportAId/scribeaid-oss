import type { IPatientRepository } from "shared-types";
import { PatientService } from "shared-services";
import { PatientRepository } from "./repository";
import { ServerPatientRepository } from "./server-repository";
import { chooseRepository } from "../storage";
import { PatientProcessor } from "./processor";

export const patientService = new PatientService({
  repository: chooseRepository<IPatientRepository>(
    () => new PatientRepository(),
    () => new ServerPatientRepository(),
  ),
  processor: new PatientProcessor(),
});
