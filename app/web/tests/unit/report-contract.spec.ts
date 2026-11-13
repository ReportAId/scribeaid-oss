import { expect, test } from "@playwright/test";
import type {
  IPatientService,
  IReportRepository,
  ITemplateService,
  IVisitService,
  ReportData,
} from "shared-types";
import { ReportService } from "../../../shared/services/src/report";
import { ReportProvider } from "../../../shared/browser/src/report/provider";
import { ReportProcessor } from "../../../shared/browser/src/report/processor";
import { ReportRepository } from "../../../shared/browser/src/report/repository";

const runtimeGlobals = globalThis as typeof globalThis & {
  __API_URL__?: string;
};
const originalFetch = globalThis.fetch;

const sections = [
  { id: "anamnesi", title: "Anamnesi", description: "", content: "Febbre." },
];
const backendResponse = { report: JSON.stringify(sections), sections };

function mockGenerate(body: unknown) {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;
}

function serviceWith(repository: Partial<IReportRepository>) {
  const visit = { id: "v1", patientId: "p1", templateId: "t1", notes: null };
  return new ReportService({
    repository: { getAll: async () => [], ...repository } as IReportRepository,
    processor: new ReportProcessor(),
    provider: new ReportProvider(),
    visitService: {
      addTranscriptToVisit: async () => visit,
      addReportToVisit: async () => visit,
      getVisit: async () => visit,
      getVisitsByPatientId: async () => [visit],
    } as unknown as IVisitService,
    templateService: {
      getTemplateById: async () => ({ id: "t1", sections }),
    } as unknown as ITemplateService,
    // The patient summary is out of scope: stop right after the report.
    patientService: {
      getPatient: async () => {
        throw new Error("stop");
      },
    } as unknown as IPatientService,
  });
}

test.beforeEach(() => {
  runtimeGlobals.__API_URL__ = "https://scribe.test/api";
});
test.afterEach(() => {
  globalThis.fetch = originalFetch;
  delete runtimeGlobals.__API_URL__;
});

test("the backend's report is stored as the report content", async () => {
  mockGenerate(backendResponse);
  let stored: Parameters<IReportRepository["create"]>[0] | undefined;
  const service = serviceWith({
    create: async (input) => {
      stored = input;
      return { id: "r1", ...input } as unknown as ReportData;
    },
  });

  await service
    .updateVisitAndCreateReport({
      visitId: "v1",
      recordingUrl: null,
      transcription: "Il paziente riferisce febbre.",
    })
    .catch(() => {});

  expect(stored).toEqual({
    visitId: "v1",
    content: backendResponse.report,
    sections,
    templateId: "t1",
  });
});

test("a response without sections is rejected", async () => {
  mockGenerate({ report: "" });
  const error = await new ReportProvider()
    .generateReport({ transcription: "x", templateSections: [] })
    .catch((e) => e);
  expect(error.message).toMatch(/sections/);
});

test("the local repository keeps the template id", async () => {
  const items = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  };
  try {
    const report = await new ReportRepository().create({
      visitId: "v1",
      content: backendResponse.report,
      sections,
      templateId: "t1",
    });
    expect(report.templateId).toBe("t1");
  } finally {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
