import { getApi } from "@/lib/utils";
import { queryOptions, useQuery } from "@tanstack/react-query";

export const patientByIdQueryOptions = (patientId: string) =>
  queryOptions({
    queryKey: ["patient", "by-id", patientId] as const,
    queryFn: () => {
      const api = getApi();
      return api.getPatient(patientId);
    },
    enabled: !!patientId,
  });

export function usePatientById(patientId: string) {
  return useQuery(patientByIdQueryOptions(patientId));
}
