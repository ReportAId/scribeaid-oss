import { visitService } from "shared-browser";
import type { Api } from "shared-types";

export const visit: Pick<
  Api,
  | "getVisit"
  | "createVisit"
  | "addTranscriptToVisit"
  | "getAllVisits"
  | "listVisits"
  | "updateVisitNotes"
> = {
  getVisit: visitService.getVisit.bind(visitService),
  createVisit: visitService.createVisit.bind(visitService),
  getAllVisits: visitService.getAllVisits.bind(visitService),
  addTranscriptToVisit: visitService.addTranscriptToVisit.bind(visitService),
  listVisits: visitService.listVisits.bind(visitService),
  updateVisitNotes: visitService.updateVisitNotes.bind(visitService),
};
