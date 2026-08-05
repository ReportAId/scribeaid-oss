import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { visitByIdQueryOptions } from "./visit-by-id";

export const templateByVisitQueryOptions = (visitId: string) =>
  queryOptions({
    queryKey: ["template", "by-visit", visitId] as const,
    queryFn: async ({ client }) => {
      const api = getApi();
      const visit = await client.fetchQuery(visitByIdQueryOptions(visitId));
      return api.getTemplateById(visit.templateId);
    },
    enabled: !!visitId,
  });

export function useTemplateByVisit(visitId: string) {
  return useQuery(templateByVisitQueryOptions(visitId));
}
