import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const templateSectionsQueryOptions = (group?: string) =>
  queryOptions({
    queryKey: ["template", "sections", group] as const,
    queryFn: async ({ queryKey }) => {
      const api = getApi();
      const group = queryKey[2];
      return api.getTemplateSections(group);
    },
    initialData: [],
  });

export function useTemplateSections(group?: string) {
  return useQuery(templateSectionsQueryOptions(group));
}
