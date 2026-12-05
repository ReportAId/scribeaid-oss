import type {
  ITemplateRepository,
  ITemplateService,
  TemplateSection,
} from "shared-types";

export class TemplateService implements ITemplateService {
  private repository: ITemplateRepository;

  constructor(deps: { repository: ITemplateRepository }) {
    this.repository = deps.repository;
  }

  injectDeps(deps: { repository?: ITemplateRepository }) {
    if (deps.repository) this.repository = deps.repository;
  }

  async getTemplateById(templateId: string) {
    return this.repository.getById(templateId);
  }

  async getTemplates() {
    return await this.repository.getAll();
  }

  async getTemplateSections(group?: string) {
    return await this.repository.getSections(group);
  }

  async createTemplate(input: {
    name: string;
    description?: string;
    sections: TemplateSection[];
  }) {
    return this.repository.create(input);
  }
}
