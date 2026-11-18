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
 * The header printed on reports: the deployment's when the operator set one
 * (`managed`), otherwise the doctor's own from Settings.
 */
export function useReportHeader() {
  const deployment = useQuery(deploymentSettingsQueryOptions);
  const config = useAppConfig();
  const managed = deployment.data?.reportHeader ?? null;
  return {
    isLoading: deployment.isLoading || config.isLoading,
    managed: managed != null,
    header: (managed ?? config.data?.reportHeader ?? "").trim(),
  };
}
