import type {
  AppConfig,
  IConfigRepository,
  IConfigService,
} from "shared-types";

export class ConfigService implements IConfigService {
  private repository: IConfigRepository;

  constructor(deps: { repository: IConfigRepository }) {
    this.repository = deps.repository;
  }

  injectDeps(deps: { repository?: IConfigRepository }) {
    if (deps.repository) this.repository = deps.repository;
  }

  async getAppConfig(): Promise<AppConfig> {
    const config = await this.repository.getAppConfig();
    if (config === null) {
      return {
        greetingTemplate: "Buongiorno Dott. {surname}",
        isConfigured: false,
        doctorFirstName: "",
        doctorLastName: "",
        doctorEmail: "",
        patientIdentifier: "email",
        requireConsent: true,
        reportHeader: "",
        reportLogo: "",
      };
    }
    return config;
  }

  async setAppConfig(config: Partial<Omit<AppConfig, "isConfigured">>) {
    const { isConfigured: _ignored, ...currentConfig } =
      await this.getAppConfig();
    return this.repository.setAppConfig({
      ...currentConfig,
      ...config,
    });
  }

  resetAppConfig() {
    return this.repository.deleteAppConfig();
  }
}
