import { TemplateData } from "shared-types";
import { DEMO_SECTIONS } from "./sections";

export const DEFAULT_TEMPLATES: TemplateData[] = [
  {
    id: "default_0",
    name: "Template di esempio 1",
    description: "Un template di esempio per dimostrazione.",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    sections: DEMO_SECTIONS,
    source: "default",
  },
];
