import type { DoctorData, IDoctorRepository } from "shared-types";
import { z } from "zod";

const _doctorSchema = z.object({
  id: z.string(),
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  specialty: z.string(),
  initials: z.string().optional().nullable(),
  isDeleted: z.boolean().optional(),
  updatedAt: z.string(),
  createdAt: z.string(),
});
const _doctorsListSchema = z.array(_doctorSchema);
const _storageKeys = {
  currentDoctor: "currentDoctor",
  doctors: "doctorsList",
};

type DoctorsList = DoctorData[];

export class DoctorRepository implements IDoctorRepository {
  private storageKeys = _storageKeys;
  private doctorSchema = _doctorSchema;
  private doctorListSchema = _doctorsListSchema;

  constructor() {
    void this.doctorSchema; // to avoid unused var warning
  }

  private async loadAllDoctors(): Promise<DoctorsList> {
    try {
      const raw = localStorage.getItem(this.storageKeys.doctors);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      return await this.doctorListSchema.parseAsync(parsed);
    } catch (e) {
      console.error("Error parsing doctorsList from localStorage:", e);
      return [];
    }
  }

  private async saveAllDoctors(doctors: DoctorsList): Promise<void> {
    try {
      localStorage.setItem(this.storageKeys.doctors, JSON.stringify(doctors));
    } catch (e) {
      console.error("Error saving doctorsList to localStorage:", e);
      throw e;
    }
  }

  private async loadCurrentDoctorId(): Promise<string | null> {
    try {
      const raw = localStorage.getItem(this.storageKeys.currentDoctor);
      if (!raw) return null;
      return await z.string().parseAsync(JSON.parse(raw));
    } catch (e) {
      console.error("Error parsing currentDoctor from localStorage:", e);
      return null;
    }
  }

  private async saveCurrentDoctorId(doctorId: string): Promise<void> {
    try {
      localStorage.setItem(
        this.storageKeys.currentDoctor,
        JSON.stringify(doctorId),
      );
    } catch (e) {
      console.error("Error saving currentDoctor to localStorage:", e);
      throw e;
    }
  }

  async getCurrentDoctor(): Promise<DoctorData> {
    const currentDoctorId = await this.loadCurrentDoctorId();
    if (!currentDoctorId) {
      throw new Error("No current doctor set");
    }
    return await this.getById(currentDoctorId);
  }

  async setCurrentDoctor(doctor: DoctorData): Promise<void> {
    const doctorId = doctor.id as string | null;
    if (!doctorId) {
      throw new Error("Doctor ID is required");
    }
    console.log("Setting current doctor:", doctor);

    const allDoctors = await this.loadAllDoctors();
    const existingDoctorIndex = allDoctors.findIndex((d) => d.id === doctorId);

    if (existingDoctorIndex !== -1) {
      // Update existing doctor
      allDoctors[existingDoctorIndex] = doctor;
    } else {
      // Add new doctor
      allDoctors.push(doctor);
    }

    await this.saveAllDoctors(allDoctors);
    await this.saveCurrentDoctorId(doctorId);
  }

  async setCurrentDoctorEmail(email: string): Promise<any> {
    const currentDoctorId = await this.loadCurrentDoctorId();
    if (!currentDoctorId) {
      throw new Error("No current doctor to set email for");
    }

    const allDoctors = await this.loadAllDoctors();
    const currentDoctorIndex = allDoctors.findIndex(
      (d) => d.id === currentDoctorId,
    );
    if (currentDoctorIndex === -1) {
      throw new Error("Current doctor not found");
    }

    allDoctors[currentDoctorIndex] = {
      ...allDoctors[currentDoctorIndex],
      email,
    };
    await this.saveAllDoctors(allDoctors);
  }

  private async getDoctorByPredicate(
    predicate: (d: DoctorData) => boolean,
  ): Promise<DoctorData | null> {
    const allDoctors = await this.loadAllDoctors();
    return allDoctors.find(predicate) || null;
  }

  async getById(doctorId: string) {
    const doctor = await this.getDoctorByPredicate((d) => {
      return d.id === doctorId;
    });
    if (!doctor) {
      throw new Error(`Doctor with id ${doctorId} not found`);
    }
    return doctor;
  }

  async getByEmail(email: string): Promise<any> {
    const doctor = await this.getDoctorByPredicate((d) => d.email === email);
    if (!doctor) {
      throw new Error(`Doctor with email ${email} not found`);
    }
    return doctor;
  }

  async create(input: {
    name: string;
    surname: string;
    email: string;
    specialty: string;
    initials?: string | null;
    isDefault?: boolean;
  }) {
    const newDoctor: DoctorData = {
      id: crypto.randomUUID(),
      name: input.name,
      surname: input.surname,
      email: input.email,
      specialty: input.specialty,
      initials: input.initials || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDefault: input.isDefault || false,
    };

    const allDoctors = await this.loadAllDoctors();
    allDoctors.push(newDoctor);
    await this.saveAllDoctors(allDoctors);
    return newDoctor;
  }
}
