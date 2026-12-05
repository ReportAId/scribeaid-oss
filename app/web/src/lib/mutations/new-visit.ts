import { useMutation, mutationOptions } from "@tanstack/react-query";
import { getApi } from "../utils";

export const newVisitMutationOptions = mutationOptions({
  async mutationFn(input: {
    email?: string | null;
    fiscalCode?: string | null;
    firstName?: string;
    lastName?: string;
    templateId?: string;
  }) {
    const api = getApi();
    return api.createVisit(input);
  },
});

export function useNewVisit() {
  return useMutation(newVisitMutationOptions);
}
