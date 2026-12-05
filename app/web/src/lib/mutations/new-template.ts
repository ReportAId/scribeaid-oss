import { useMutation, mutationOptions } from "@tanstack/react-query";
import { getApi } from "../utils";
import type { TemplateSection } from "shared-types";
import { templatesQueryOptions } from "../queries/template-all";

export const newTemplateMutationOptions = mutationOptions({
  async mutationFn(input: {
    name: string;
    description?: string;
    sections: TemplateSection[];
  }) {
    const api = getApi();
    return api.createTemplate(input);
  },
  async onSuccess(_, __, ___, { client }) {
    // Invalidate any queries if needed
    await client.invalidateQueries(templatesQueryOptions);
  },
});

export function useNewTemplate() {
  return useMutation(newTemplateMutationOptions);
}
