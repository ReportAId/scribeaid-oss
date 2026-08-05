import { useMutation, mutationOptions } from "@tanstack/react-query";
import { getApi } from "../utils";
import { reportByIdQueryOptions } from "../queries/report-by-id";

export const editReportSectionMutationOptions = mutationOptions({
  async mutationFn(input: {
    reportId: string;
    sectionId: string;
    content: string;
  }) {
    const api = getApi();
    const newReport = await api.updateReportSection(
      input.reportId,
      input.sectionId,
      input.content,
    );
    return newReport;
  },
  onSuccess: async ({ id }, _, __, { client }) => {
    const queryOptions = reportByIdQueryOptions(id);
    const rootKey = queryOptions.queryKey[0];
    await client.invalidateQueries({ queryKey: [rootKey] });
  },
  onError: (error) => {
    console.error("Error creating new report:", error);
  },
});

export function useEditReportSection() {
  return useMutation(editReportSectionMutationOptions);
}
