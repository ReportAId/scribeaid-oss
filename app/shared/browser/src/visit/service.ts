import type { IVisitRepository } from "shared-types";
import { VisitService } from "shared-services";
import { VisitRepository } from "./repository";
import { ServerVisitRepository } from "./server-repository";
import { chooseRepository } from "../storage";

export const visitService = new VisitService({
  repository: chooseRepository<IVisitRepository>(
    () => new VisitRepository(),
    () => new ServerVisitRepository(),
  ),
  templateService: null!,
  patientService: null!,
  doctorService: null!,
});
