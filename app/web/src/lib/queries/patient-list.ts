import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const patientListQueryOptions = queryOptions({
  queryKey: ["patient", "list", "all"],
  queryFn: async () => {
    const api = getApi();
    return (await api.getAllPatients()) ?? [];
  },
});

export function usePatientList() {
  return useQuery(patientListQueryOptions);
}
