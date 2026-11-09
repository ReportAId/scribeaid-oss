import type { IDoctorRepository } from "shared-types";
import { DoctorService } from "shared-services";
import { DoctorRepository } from "./repository";
import { ServerDoctorRepository } from "./server-repository";
import { chooseRepository } from "../storage";

export const doctorService = new DoctorService({
  repository: chooseRepository<IDoctorRepository>(
    () => new DoctorRepository(),
    () => new ServerDoctorRepository(),
  ),
});
