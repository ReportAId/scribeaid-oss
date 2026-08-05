import { TemplateService } from "shared-services";
import { TemplateRepository } from "./repository";

export const templateService = new TemplateService({
  repository: new TemplateRepository(),
});
