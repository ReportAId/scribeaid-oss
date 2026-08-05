import { templateService } from "shared-browser";
import type { Api } from "shared-types";

export const template: Pick<
  Api,
  "getTemplates" | "getTemplateById" | "createTemplate" | "getTemplateSections"
> = {
  getTemplates: templateService.getTemplates.bind(templateService),
  getTemplateById: templateService.getTemplateById.bind(templateService),
  createTemplate: templateService.createTemplate.bind(templateService),
  getTemplateSections:
    templateService.getTemplateSections.bind(templateService),
};
