import { queryOptions, useQuery } from "@tanstack/react-query";
import { getDeploymentSettings } from "shared-browser";
import { useAppConfig } from "./app-config";

export const deploymentSettingsQueryOptions = queryOptions({
  queryKey: ["deployment-settings"],
  queryFn: getDeploymentSettings,
  staleTime: Infinity,
  // Unreachable: fall back to the doctor's header rather than wait.
  retry: 1,
});

/**
 * The header and logo printed on reports: the deployment's when the operator
 * set either (`managed`), otherwise the doctor's own from Settings.
 */
export function useReportHeader() {
  const deployment = useQuery(deploymentSettingsQueryOptions);
  const config = useAppConfig();
  const fixed = deployment.data;
  // Either one set by the operator makes both the deployment's.
  const managed = fixed?.reportHeader != null || fixed?.reportLogo != null;
  return {
    isLoading: deployment.isLoading || config.isLoading,
    managed,
    header: (
      (managed ? fixed?.reportHeader : config.data?.reportHeader) ?? ""
    ).trim(),
    logo: (managed ? fixed?.reportLogo : config.data?.reportLogo) ?? "",
  };
}
