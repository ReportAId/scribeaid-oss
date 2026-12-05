import { expect, test } from "@playwright/test";
import { countUncertain, findUncertainContexts } from "../../src/lib/uncertain";

const TRANSCRIPT =
  "Ho mal di stomaco da una settimana. " +
  "Per lo stomaco le prescrivo il... prazolo, venti milligrammi, una compressa al mattino. " +
  "Ci rivediamo tra una... Settimana se la febbre non passa.";

test("finds a garbled drug name in the transcript", () => {
  const [context] = findUncertainContexts(
    "Consigliata: …prazolo [?] 20 mg al mattino.",
    TRANSCRIPT,
  );
  expect(context.report.match).toBe("prazolo [?]");
  expect(context.transcript?.match.toLowerCase()).toBe("prazolo");
  expect(context.transcript?.before).toContain("prescrivo il");
});

test("finds a word cut between two transcription chunks", () => {
  const [context] = findUncertainContexts(
    "Follow-up: controllo tra una settimana. Ti mana[?] se la febbre non passa.",
    TRANSCRIPT,
  );
  expect(context.transcript?.match.toLowerCase()).toBe("mana");
  // The occurrence next to "se la febbre", not the earlier "da una settimana".
  expect(context.transcript?.before).toContain("tra una... Setti");
  expect(context.transcript?.after).toContain("se la febbre");
});

test("several marks, one not found", () => {
  const contexts = findUncertainContexts(
    "Farmaco: xyzolo [?]\nDose: [?]",
    TRANSCRIPT,
  );
  expect(contexts).toHaveLength(2);
  expect(countUncertain("Farmaco: xyzolo [?]\nDose: [?]")).toBe(2);
  expect(contexts[0].transcript).toBeNull();
  expect(contexts[1].transcript).toBeNull();
});

test("no transcript, no match", () => {
  const [context] = findUncertainContexts("…prazolo [?]", null);
  expect(context.transcript).toBeNull();
  expect(context.report.match).toContain("[?]");
});
