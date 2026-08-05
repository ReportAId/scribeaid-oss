import type { IConfigRepository, IConfigService } from "shared-types";

export class ConfigService implements IConfigService {
  private repository: IConfigRepository;

  constructor(deps: { repository: IConfigRepository }) {
    this.repository = deps.repository;
  }

  injectDeps(deps: { repository?: IConfigRepository }) {
    if (deps.repository) this.repository = deps.repository;
  }

  async getAppConfig(): Promise<{
    greetingTemplate: string;
    isConfigured: boolean;
    doctorFirstName: string;
    doctorLastName: string;
    doctorEmail: string;
  }> {
    const config = await this.repository.getAppConfig();
    if (config === null) {
      return {
        greetingTemplate: "Buongiorno Dott. {surname}",
        isConfigured: false,
        doctorFirstName: "",
        doctorLastName: "",
        doctorEmail: "",
      };
    }
    return config;
  }

  async setAppConfig(config: {
    greetingTemplate?: string;
    doctorFirstName?: string;
    doctorLastName?: string;
    doctorEmail?: string;
  }) {
    const currentConfig = await this.getAppConfig();
    return this.repository.setAppConfig({
      ...currentConfig,
      ...config,
    });
  }

  resetAppConfig() {
    return this.repository.deleteAppConfig();
  }
}
