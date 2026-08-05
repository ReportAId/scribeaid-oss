import { DoctorService } from "shared-services";
import { DoctorRepository } from "./repository";

export const doctorService = new DoctorService({
  repository: new DoctorRepository(),
});
