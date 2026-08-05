import { useMutation, mutationOptions } from "@tanstack/react-query";
import { getApi } from "../utils";
import { reportByVisitIdQueryOptions } from "../queries/report-by-visit";
import { visitByIdQueryOptions } from "../queries/visit-by-id";
import { patientByVisitIdQueryOptions } from "../queries/patient-by-visit";

export const newReportMutationOptions = mutationOptions({
  async mutationFn(input: {
    visitId: string;
    recordingUrl: string | null;
    transcription: string;
    doctorNotes?: string;
  }) {
    const api = getApi();
    const newReport = await api.updateVisitAndCreateReport(input);
    return newReport;
  },
  onSuccess: async ({ visitId }, _, __, { client }) => {
    const reportQueryKey = reportByVisitIdQueryOptions(visitId).queryKey;
    const visitQueryKey = visitByIdQueryOptions(visitId).queryKey;
    const patientQueryKey = patientByVisitIdQueryOptions(visitId).queryKey;

    // Invalidate all related queries to ensure fresh data
    await Promise.all([
      client.invalidateQueries({
        queryKey: reportQueryKey.slice(0, 1),
      }),
      client.invalidateQueries({
        queryKey: visitQueryKey.slice(0, 1),
      }),
      client.invalidateQueries({
        queryKey: patientQueryKey.slice(0, 1),
      }),
    ]);
  },
  onError: (error) => {
    console.error("Error creating new report:", error);
  },
});

export function useNewReport() {
  return useMutation(newReportMutationOptions);
}
