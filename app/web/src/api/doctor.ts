import type { Api } from "shared-types";
import { doctorService } from "shared-browser";

export const doctor: Pick<
  Api,
  | "createDoctor"
  | "getDoctorByEmail"
  | "getCurrentDoctor"
  | "setCurrentDoctor"
  | "updateCurrentDoctor"
> = {
  createDoctor: doctorService.createDoctor.bind(doctorService),
  getDoctorByEmail: doctorService.getDoctorByEmail.bind(doctorService),
  setCurrentDoctor: doctorService.setCurrentDoctor.bind(doctorService),
  getCurrentDoctor: doctorService.getCurrentDoctor.bind(doctorService),
  updateCurrentDoctor: doctorService.updateCurrentDoctor.bind(doctorService),
};
