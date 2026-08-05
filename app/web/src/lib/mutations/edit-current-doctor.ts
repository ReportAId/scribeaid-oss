import { useMutation, mutationOptions } from "@tanstack/react-query";
import { getApi } from "../utils";
import { currentDoctorQueryOptions } from "../queries/current-doctor";

export const editCurrentDoctorMutationOptions = mutationOptions({
  async mutationFn(input: {
    name: string;
    surname: string;
    specialty: string;
  }) {
    const api = getApi();
    const doctor = await api.updateCurrentDoctor({
      name: input.name,
      surname: input.surname,
      specialty: input.specialty,
    });
    return doctor;
  },
  onSuccess: async (_, __, ___, { client }) => {
    await client.invalidateQueries(currentDoctorQueryOptions);
  },
  onError: (error) => {
    console.error("Error updating doctor", error);
  },
});

export function useEditCurrentDoctor() {
  return useMutation(editCurrentDoctorMutationOptions);
}
