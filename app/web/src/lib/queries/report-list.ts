import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const reportListQueryOptions = queryOptions({
  queryKey: ["report", "list", "all"],
  queryFn: async () => {
    const api = getApi();
    return (await api.getAllReports()) ?? [];
  },
});

export function useReportList() {
  return useQuery(reportListQueryOptions);
}
