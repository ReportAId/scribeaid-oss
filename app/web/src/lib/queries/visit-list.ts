import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { VisitListFilters } from "shared-types";

export const visitListQueryOptions = (filters: VisitListFilters = {}) =>
  queryOptions({
    queryKey: ["visit", "list", filters] as const,
    queryFn: async ({ queryKey }) => {
      try {
        const api = getApi();
        return api.listVisits(queryKey[2]);
      } catch (error) {
        console.error("Error fetching visit list:", error);
        return [];
      }
    },
    initialData: [], // important to have a stable reference
  });

export function useVisitList(filters: VisitListFilters = {}) {
  return useQuery(visitListQueryOptions(filters));
}
