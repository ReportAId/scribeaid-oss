import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const visitByIdQueryOptions = (visitId: string) =>
  queryOptions({
    queryKey: ["visit", "by-id", visitId] as const,
    queryFn: () => {
      const api = getApi();
      return api.getVisit(visitId);
    },
    enabled: !!visitId,
  });

export function useVisitById(visitId: string) {
  return useQuery(visitByIdQueryOptions(visitId));
}
