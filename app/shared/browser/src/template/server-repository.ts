import type {
  ITemplateRepository,
  TemplateData,
  TemplateSection,
} from "shared-types";
import { apiGetOrNull, apiList, apiRequest, isServerId } from "../server-api";
import { ALL_SECTIONS } from "./data/sections";
import { DEFAULT_TEMPLATES } from "./data/templates";

type StoredTemplate = Omit<TemplateData, "source">;

const custom = (template: StoredTemplate): TemplateData => ({
  ...template,
  description: template.description ?? undefined,
  source: "custom",
});

/** Built-in templates from the app, custom ones from `/api/v1/templates`. */
export class ServerTemplateRepository implements ITemplateRepository {
  async getAll(): Promise<TemplateData[]> {
    const stored = await apiList<StoredTemplate>("/templates");
    return [...DEFAULT_TEMPLATES, ...stored.map(custom)];
  }

  async getById(templateId: string): Promise<TemplateData> {
    const builtIn = DEFAULT_TEMPLATES.find((t) => t.id === templateId);
    if (builtIn) return builtIn;
    const stored = isServerId(templateId)
      ? await apiGetOrNull<StoredTemplate>(`/templates/${templateId}`)
      : null;
    if (!stored) throw new Error("Template not found");
    return custom(stored);
  }

  async getSections(group?: string): Promise<TemplateSection[]> {
    if (!group) return ALL_SECTIONS;
    return ALL_SECTIONS.filter((section) => section.group === group);
  }

  async create(input: {
    name: string;
    description?: string;
    sections: TemplateSection[];
  }): Promise<TemplateData> {
    return custom(
      await apiRequest<StoredTemplate>("POST", "/templates", { body: input }),
    );
  }
}
