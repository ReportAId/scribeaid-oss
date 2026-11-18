import { resolveApiBaseUrl } from "./backend-url";

/** What the operator fixes for everyone on this deployment (`/settings`). */
export type DeploymentSettings = {
  /** null: not fixed, each doctor sets their own. */
  reportHeader: string | null;
  /** Logo URL (https or data:image) for everyone; null when not fixed. */
  reportLogo: string | null;
};

export async function getDeploymentSettings(): Promise<DeploymentSettings> {
  const res = await fetch(resolveApiBaseUrl() + "/settings");
  if (!res.ok) throw new Error(`settings failed: ${res.status}`);
  const data = (await res.json()) as Partial<DeploymentSettings>;
  return {
    reportHeader:
      typeof data.reportHeader === "string" && data.reportHeader.trim()
        ? data.reportHeader
        : null,
    reportLogo:
      typeof data.reportLogo === "string" && data.reportLogo
        ? data.reportLogo
        : null,
  };
}
