import type {
  IDoctorService,
  IDoctorRepository,
  DoctorData,
} from "shared-types";

export class DoctorService implements IDoctorService {
  private repository: IDoctorRepository;

  constructor(deps: { repository: IDoctorRepository }) {
    this.repository = deps.repository;
  }

  injectDeps(deps: { repository?: IDoctorRepository }) {
    if (deps.repository) this.repository = deps.repository;
  }

  async getDoctor(docId: string) {
    const doctor = this.repository.getById(docId);
    if (!doctor) {
      throw new Error(`Doctor with id ${docId} not found`);
    }
    return doctor;
  }

  async getDoctorByEmail(email: string) {
    return await this.repository.getByEmail(email);
  }

  async createDoctor(input: {
    name: string;
    surname: string;
    email: string;
    specialty: string;
    initials?: string | null;
    isDefault?: boolean;
  }) {
    return await this.repository.create(input);
  }

  async setCurrentDoctor(doctor: any) {
    return this.repository.setCurrentDoctor(doctor);
  }

  async updateCurrentDoctor(input: {
    name: string;
    surname: string;
    specialty: string;
  }) {
    const currentDoctor = await this.getCurrentDoctor();
    if (!currentDoctor) throw new Error("No current doctor to update");

    const { name, surname, specialty } = input;
    let initials = name.charAt(0).toUpperCase();
    initials += surname.charAt(0).toUpperCase();

    const updatedDoctor: DoctorData = {
      ...currentDoctor,
      name,
      surname,
      specialty,
      initials,
      updatedAt: new Date().toISOString(),
      isDefault: false,
    };

    await this.repository.setCurrentDoctor(updatedDoctor);
    return updatedDoctor;
  }

  async getCurrentDoctor() {
    let currentDoctor: DoctorData;
    try {
      currentDoctor = await this.repository.getCurrentDoctor();
    } catch (error) {
      console.warn("No current doctor found, creating a default one.");
      currentDoctor = await this.createDoctor({
        name: "Eric",
        surname: "Topol",
        email: "eric.topol@example.com",
        specialty: "Medicina Generale",
        isDefault: true,
      });
      await this.repository.setCurrentDoctor(currentDoctor);
    }
    return currentDoctor;
  }
}
