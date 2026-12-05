import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const templatesQueryOptions = queryOptions({
  queryKey: ["template", "all"],
  queryFn: async () => {
    const api = getApi();
    return api.getTemplates();
  },
  initialData: [],
});

export function useTemplates() {
  return useQuery(templatesQueryOptions);
}
