import { queryOptions, useQuery } from "@tanstack/react-query";
import { visitByIdQueryOptions } from "./visit-by-id";
import { patientByIdQueryOptions } from "./patient-by-id";

export const patientByVisitIdQueryOptions = (visitId: string) => {
  return queryOptions({
    queryKey: ["patient", "by-visit", visitId] as const,
    queryFn: async ({ client }) => {
      const visit = await client.fetchQuery(visitByIdQueryOptions(visitId));
      if (!visit.patientId) throw new Error("Visit has no patientId");
      const patient = await client.fetchQuery(
        patientByIdQueryOptions(visit.patientId),
      );
      return patient;
    },
    enabled: !!visitId,
  });
};

export function usePatientByVisit(visitId: string) {
  return useQuery(patientByVisitIdQueryOptions(visitId));
}
