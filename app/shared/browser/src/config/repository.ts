import type { AppConfig, IConfigRepository } from "shared-types";
import z from "zod";

// The visit settings were added later: configs saved before them get the
// defaults instead of failing validation and losing the doctor's data.
export const appConfigSchema = z.object({
  greetingTemplate: z.string(),
  doctorFirstName: z.string(),
  doctorLastName: z.string(),
  doctorEmail: z.string(),
  patientIdentifier: z.enum(["email", "fiscalCode"]).default("email"),
  requireConsent: z.boolean().default(true),
  reportHeader: z.string().default(""),
  reportLogo: z.string().default(""),
  isConfigured: z.boolean().optional(),
});

export class ConfigRepository implements IConfigRepository {
  private storageKey = "appConfig";
  async getAppConfig(): Promise<AppConfig> {
    // browser side implementation
    // Use localStorage to get config
    const item = localStorage.getItem(this.storageKey);
    const parsed = item ? JSON.parse(item) : null;
    if (parsed !== null) {
      try {
        const config = await appConfigSchema.parseAsync(parsed);
        return {
          ...config,
          isConfigured: true,
        };
      } catch {
        console.warn("Invalid config in storage, returning default");
      }
    }
    return {
      greetingTemplate: "Hello, how can I assist you today?",
      doctorFirstName: "",
      doctorLastName: "",
      doctorEmail: "",
      patientIdentifier: "email",
      requireConsent: true,
      reportHeader: "",
      reportLogo: "",
      isConfigured: false,
    };
  }

  async setAppConfig(
    config: Partial<Omit<AppConfig, "isConfigured">>,
  ): Promise<void> {
    // browser side implementation
    // Use localStorage to save config
    localStorage.setItem(this.storageKey, JSON.stringify(config));
  }

  async deleteAppConfig(): Promise<void> {
    // browser side implementation
    // Use localStorage to delete config
    localStorage.removeItem(this.storageKey);
  }
}
