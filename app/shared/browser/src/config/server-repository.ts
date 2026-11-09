import type { AppConfig, IConfigRepository } from "shared-types";
import { apiGetOrNull, apiRequest } from "../server-api";
import { appConfigSchema } from "./repository";

/** The doctor's app settings, stored on the server (`/api/v1/config`). */
export class ServerConfigRepository implements IConfigRepository {
  async getAppConfig(): Promise<AppConfig | null> {
    const stored = await apiGetOrNull<{ data: unknown }>("/config");
    if (!stored) return null;
    const parsed = await appConfigSchema.safeParseAsync(stored.data);
    return parsed.success ? { ...parsed.data, isConfigured: true } : null;
  }

  async setAppConfig(
    config: Partial<Omit<AppConfig, "isConfigured">>,
  ): Promise<void> {
    await apiRequest("PUT", "/config", { body: { data: config } });
  }

  async deleteAppConfig(): Promise<void> {
    await apiRequest("DELETE", "/config");
  }
}
