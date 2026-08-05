import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const currentDoctorQueryOptions = queryOptions({
  queryKey: ["doctors", "current"],
  queryFn: async () => {
    const api = getApi();
    return api.getCurrentDoctor();
  },
});

export function useCurrentDoctor() {
  return useQuery(currentDoctorQueryOptions);
}
