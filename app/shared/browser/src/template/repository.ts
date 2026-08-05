import { ALL_SECTIONS } from "./data/sections";
import { DEFAULT_TEMPLATES } from "./data/templates";
import {
  ITemplateRepository,
  TemplateData,
  TemplateSection,
} from "shared-types";

export class TemplateRepository implements ITemplateRepository {
  private storageKeys = {
    templates: "templatesList",
  };

  private async loadAllTemplates(): Promise<TemplateData[]> {
    try {
      const raw = localStorage.getItem(this.storageKeys.templates);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      } else {
        console.warn(
          "Unexpected value in localStorage for templatesList – resetting to []",
        );
        return [];
      }
    } catch (e) {
      console.error("Error parsing templatesList from localStorage:", e);
      return [];
    }
  }

  private async saveAllTemplates(templates: TemplateData[]): Promise<void> {
    try {
      localStorage.setItem(
        this.storageKeys.templates,
        JSON.stringify(templates),
      );
    } catch (e) {
      console.error("Error saving templatesList to localStorage:", e);
      throw e;
    }
  }

  private async findByPredicate(
    predicate: (template: TemplateData) => boolean,
  ): Promise<TemplateData | null> {
    const allTemplates = await this.getAll(); // not loadAllTemplates to include defaults
    allTemplates.forEach((template) => {
      console.log(`Template ID: ${template.id}, Name: ${template.name}`);
    });
    return allTemplates.find(predicate) || null;
  }

  async getById(templateId: string): Promise<TemplateData> {
    const template = await this.findByPredicate(
      (template) => template.id === templateId,
    );
    if (!template) {
      throw new Error("Template not found");
    }
    return template;
  }

  async getAll(): Promise<TemplateData[]> {
    const allTemplates = await this.loadAllTemplates();
    return [...DEFAULT_TEMPLATES, ...allTemplates];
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
    const allTemplates = await this.loadAllTemplates();

    const newTemplate: TemplateData = {
      id: crypto.randomUUID(),
      name: input.name,
      description: input.description,
      sections: input.sections,
      source: "custom",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    allTemplates.push(newTemplate);
    await this.saveAllTemplates(allTemplates);

    return newTemplate;
  }
}
