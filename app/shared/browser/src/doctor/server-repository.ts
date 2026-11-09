import type { DoctorData, IDoctorRepository } from "shared-types";
import { apiGetOrNull, apiRequest } from "../server-api";

type Me = { userId: string; email: string | null };

/**
 * The doctor is the signed-in user (`/api/v1/doctor`). Until they save their
 * profile, the current doctor is an empty one marked `isDefault`, so the app
 * asks for their name instead of storing a placeholder.
 */
export class ServerDoctorRepository implements IDoctorRepository {
  async getCurrentDoctor(): Promise<DoctorData> {
    const doctor = await apiGetOrNull<Omit<DoctorData, "isDefault">>("/doctor");
    if (doctor)
      return { ...doctor, email: doctor.email ?? "", isDefault: false };
    const me = await apiRequest<Me>("GET", "/me");
    const now = new Date().toISOString();
    return {
      id: me.userId,
      name: "",
      surname: "",
      email: me.email ?? "",
      specialty: "",
      initials: null,
      createdAt: now,
      updatedAt: now,
      isDefault: true,
    };
  }

  async setCurrentDoctor(doctor: DoctorData): Promise<void> {
    await this.save(doctor);
  }

  async create(input: {
    name: string;
    surname: string;
    email: string;
    specialty: string;
    initials?: string | null;
  }): Promise<DoctorData> {
    return this.save(input);
  }

  async getById(doctorId: string): Promise<DoctorData> {
    const doctor = await this.getCurrentDoctor();
    if (doctor.id !== doctorId)
      throw new Error(`Doctor with id ${doctorId} not found`);
    return doctor;
  }

  async getByEmail(email: string): Promise<DoctorData> {
    const doctor = await this.getCurrentDoctor();
    if (doctor.email !== email)
      throw new Error(`Doctor with email ${email} not found`);
    return doctor;
  }

  private async save(doctor: {
    name: string;
    surname: string;
    specialty: string;
    initials?: string | null;
  }): Promise<DoctorData> {
    const saved = await apiRequest<DoctorData>("PUT", "/doctor", {
      body: {
        name: doctor.name,
        surname: doctor.surname,
        specialty: doctor.specialty,
        initials: doctor.initials ?? null,
      },
    });
    return { ...saved, email: saved.email ?? "", isDefault: false };
  }
}
