import type { ITemplateRepository } from "shared-types";
import { TemplateService } from "shared-services";
import { TemplateRepository } from "./repository";
import { ServerTemplateRepository } from "./server-repository";
import { chooseRepository } from "../storage";

export const templateService = new TemplateService({
  repository: chooseRepository<ITemplateRepository>(
    () => new TemplateRepository(),
    () => new ServerTemplateRepository(),
  ),
});
