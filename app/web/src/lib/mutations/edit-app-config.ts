import { useMutation, mutationOptions } from "@tanstack/react-query";
import type { AppConfig } from "shared-types";
import { getApi } from "../utils";
import { appConfigQueryOptions } from "../queries/app-config";

export const editAppConfigMutationOptions = mutationOptions({
  async mutationFn(
    input: Partial<
      Pick<
        AppConfig,
        "patientIdentifier" | "requireConsent" | "reportHeader" | "reportLogo"
      >
    >,
  ) {
    const api = getApi();
    await api.setAppConfig(input);
  },
  onSuccess: async (_, __, ___, { client }) => {
    await client.invalidateQueries(appConfigQueryOptions);
  },
  onError: () => {
    console.error("Error updating app config");
  },
});

export function useEditAppConfig() {
  return useMutation(editAppConfigMutationOptions);
}
