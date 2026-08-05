import type { IConfigRepository } from "shared-types";
import z from "zod";

export class ConfigRepository implements IConfigRepository {
  private storageKey = "appConfig";
  private schema = z.object({
    greetingTemplate: z.string(),
    doctorFirstName: z.string(),
    doctorLastName: z.string(),
    doctorEmail: z.string(),
    isConfigured: z.boolean().optional(),
  });

  async getAppConfig(): Promise<{
    greetingTemplate: string;
    doctorFirstName: string;
    doctorLastName: string;
    doctorEmail: string;
    isConfigured: boolean;
  }> {
    // browser side implementation
    // Use localStorage to get config
    const item = localStorage.getItem(this.storageKey);
    console.log("Retrieved item from storage:", item);
    const parsed = item ? JSON.parse(item) : null;
    if (parsed !== null) {
      try {
        const config = await this.schema.parseAsync(parsed);
        return {
          ...config,
          isConfigured: true,
        };
      } catch (e) {
        console.warn("Invalid config in storage, returning default", e);
      }
    }
    return {
      greetingTemplate: "Hello, how can I assist you today?",
      doctorFirstName: "",
      doctorLastName: "",
      doctorEmail: "",
      isConfigured: false,
    };
  }

  async setAppConfig(config: {
    greetingTemplate: string;
    doctorFirstName: string;
    doctorLastName: string;
    doctorEmail: string;
  }): Promise<void> {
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
