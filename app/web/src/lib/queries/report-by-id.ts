import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const reportByIdQueryOptions = (reportId: string) =>
  queryOptions({
    queryKey: ["report", "by-id", reportId] as const,
    queryFn: () => {
      const api = getApi();
      return api.getReportById(reportId);
    },
    enabled: !!reportId,
  });

export function useReportById(reportId: string) {
  return useQuery(reportByIdQueryOptions(reportId));
}
