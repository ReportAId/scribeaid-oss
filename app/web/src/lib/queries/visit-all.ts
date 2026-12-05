import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { currentDoctorQueryOptions } from "./current-doctor";

export const visitAllQueryOptions = queryOptions({
  queryKey: ["visit", "all"],
  queryFn: async ({ client }) => {
    const api = getApi();
    const doctor = await client.fetchQuery(currentDoctorQueryOptions);
    return (await api.getAllVisits(doctor.id)) ?? [];
  },
});

export function useAllVisits() {
  return useQuery(visitAllQueryOptions);
}
