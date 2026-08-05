import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const templateByIdQueryOptions = (templateId: string) =>
  queryOptions({
    queryKey: ["template", "by-id", templateId] as const,
    queryFn: () => {
      const api = getApi();
      return api.getTemplateById(templateId);
    },
    enabled: !!templateId,
  });

export function useTemplateById(templateId: string) {
  return useQuery(templateByIdQueryOptions(templateId));
}
