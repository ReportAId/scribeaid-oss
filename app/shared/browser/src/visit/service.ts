import { VisitService } from "shared-services";
import { VisitRepository } from "./repository";

export const visitService = new VisitService({
  repository: new VisitRepository(),
  templateService: null!,
  patientService: null!,
  doctorService: null!,
});
