import { queryOptions, useQuery } from "@tanstack/react-query";
import { getApi } from "../utils";

export const reportByVisitIdQueryOptions = (visitId: string) => {
  return queryOptions({
    queryKey: ["report", "by-visit", visitId] as const,
    queryFn: async () => {
      const api = getApi();
      return api.getReportByVisitId(visitId);
    },
    enabled: !!visitId,
  });
};

export function useReportByVisitId(visitId: string) {
  return useQuery(reportByVisitIdQueryOptions(visitId));
}
