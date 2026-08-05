import { queryOptions, useQuery } from "@tanstack/react-query";
import { reportByIdQueryOptions } from "./report-by-id";
import { patientByVisitIdQueryOptions } from "./patient-by-visit";
import { visitByIdQueryOptions } from "./visit-by-id";
import type { ReportData } from "shared-types";

export const reportPrintQueryOptions = (reportId: string) => {
  return queryOptions({
    queryKey: ["report", "print", reportId] as const,
    queryFn: async ({ client }) => {
      const report = (await client.fetchQuery(
        reportByIdQueryOptions(reportId),
      )) as ReportData;
      const patient = await client.fetchQuery(
        patientByVisitIdQueryOptions(report.visitId),
      );
      const visit = await client.fetchQuery(
        visitByIdQueryOptions(report.visitId),
      );
      return { report, patient, visit };
    },
    enabled: !!reportId,
  });
};

export function useReportPrint(reportId: string) {
  return useQuery(reportPrintQueryOptions(reportId));
}
