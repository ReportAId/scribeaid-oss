import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const appConfigQueryOptions = queryOptions({
  queryKey: ["app-config"],
  queryFn: async () => {
    const api = getApi();
    return api.getAppConfig();
  },
});

export function useAppConfig() {
  return useQuery(appConfigQueryOptions);
}
