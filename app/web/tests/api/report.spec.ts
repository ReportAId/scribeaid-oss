import { test, expect, type Page } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api } from "shared-types";

type GenerateRequest = {
  transcriptionText: string;
  customTemplate: { id: string; title: string }[];
};

/**
 * Stand in for the backend (which calls the LLM): /report/generate answers
 * with its real `{ report, sections }` shape, filling each template section,
 * and /patient/summary with a fixed summary.
 */
async function mockBackend(page: Page) {
  const generateRequests: GenerateRequest[] = [];
  await page.route("**/report/generate", (route) => {
    const body: GenerateRequest = route.request().postDataJSON();
    generateRequests.push(body);
    const sections = body.customTemplate.map((section, index) => ({
      ...section,
      content: `Contenuto ${section.title}`,
      order: index + 1,
    }));
    return route.fulfill({
      json: { report: JSON.stringify(sections), sections },
    });
  });
  await page.route("**/patient/summary", (route) =>
    route.fulfill({
      json: {
        summary: "Familiarità per diabete e ipertensione.",
        primaryConditions: ["Esiti di appendicectomia"],
      },
    }),
  );
  return { generateRequests };
}

async function createVisitAndReport(page: Page, transcription: string) {
  const api = await getApiHandle(page);
  const template = {
    name: "Solo anamnesi",
    sections: [
      {
        id: "anamnesi",
        title: "Anamnesi",
        description:
          "Deve sempre essere presente anche se non specificata nella conversazione. Allergie, anamnesi familiare, anamnesi fisiologica, pregressi interventi chirurgici.",
        order: 1,
      },
    ],
  };
  const createdTemplate = await page.evaluate(
    ([handle, template]) => handle.createTemplate(template),
    [api, template] as [Api, typeof template],
  );

  const createdVisit = await page.evaluate(
    async ([handle, templateId]) => {
      return await handle.createVisit({
        fiscalCode: "XXXXXX90A41H501I",
        templateId,
      });
    },
    [api, createdTemplate.id] as [Api, string],
  );
  expect(createdVisit).toBeDefined();

  const createdReport = await page.evaluate(
    async ([handle, visit, transcription]) => {
      return handle.updateVisitAndCreateReport({
        visitId: visit.id,
        recordingUrl: null,
        transcription,
      });
    },
    [api, createdVisit, transcription] as [Api, typeof createdVisit, string],
  );
  return { api, createdVisit, createdReport };
}

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
  await clearLocalStorage(page);
});

test("can update visit, create report and update patient", async ({ page }) => {
  const { generateRequests } = await mockBackend(page);
  const transcription =
    "Sono un ragazzo di 30 anni, non ho allergie conosciute, nella mia famiglia ci sono casi di diabete e ipertensione. Ho subito un intervento di appendicectomia a 10 anni.";
  const { api, createdVisit, createdReport } = await createVisitAndReport(
    page,
    transcription,
  );

  // The transcription and the visit's template went to the backend
  expect(generateRequests).toHaveLength(1);
  expect(generateRequests[0]).toMatchObject({
    transcriptionText: transcription,
    customTemplate: [expect.objectContaining({ id: "anamnesi" })],
  });

  expect(createdReport).toMatchObject({
    id: expect.any(String),
    visitId: createdVisit.id,
    sections: [
      expect.objectContaining({
        title: "Anamnesi",
        content: "Contenuto Anamnesi",
      }),
    ],
  });

  // get visit record and see if transcription and report are there
  const fetchedVisit = await page.evaluate(
    ([handle, visitId]) => {
      return handle.getVisit(visitId);
    },
    [api, createdVisit.id] as [Api, string],
  );
  expect(fetchedVisit).toMatchObject({ transcription });

  // The patient summary is updated in the background, after the report
  await expect
    .poll(() =>
      page.evaluate(([handle, visit]) => handle.getPatient(visit.patientId), [
        api,
        fetchedVisit,
      ] as [Api, typeof fetchedVisit]),
    )
    .toMatchObject({
      summary: "Familiarità per diabete e ipertensione.",
      pathologies: ["Esiti di appendicectomia"],
    });
});

test("stores the backend's report text as the report content", async ({
  page,
}) => {
  await mockBackend(page);
  const { createdReport } = await createVisitAndReport(page, "Lorem ipsum");
  expect(createdReport).toMatchObject({ content: expect.any(String) });
});

test("get pdf report", async ({ page }) => {
  await mockBackend(page);
  const { api, createdReport } = await createVisitAndReport(
    page,
    "Lorem ipsum",
  );

  expect(createdReport).toBeDefined();
  const pdfReport = await page.evaluate(
    async ([handle, reportId]) => {
      return handle.getPdfReport(reportId);
    },
    [api, createdReport.id] as [Api, string],
  );

  expect(pdfReport).toBeInstanceOf(Uint8Array);
  expect((pdfReport as Uint8Array).length).toBeGreaterThan(0);
});

test("a failing patient summary does not fail the saved report", async ({
  page,
}) => {
  await mockBackend(page);
  await page.route("**/patient/summary", (route) =>
    route.fulfill({ status: 502, json: { detail: "down" } }),
  );
  const { api, createdVisit, createdReport } = await createVisitAndReport(
    page,
    "Lorem ipsum",
  );
  expect(createdReport).toMatchObject({ visitId: createdVisit.id });
  const visit = await page.evaluate(
    ([handle, visitId]) => handle.getVisit(visitId),
    [api, createdVisit.id] as [Api, string],
  );
  expect(visit.reportId).toBe(createdReport.id);
});

test("refreshing the summary follows the saved report, not the old summary", async ({
  page,
}) => {
  await mockBackend(page);
  const { api, createdVisit, createdReport } = await createVisitAndReport(
    page,
    "Lorem",
  );
  // Let the background refresh after creation finish first
  await expect
    .poll(() =>
      page.evaluate(
        async ([handle, visitId]) => {
          const visit = await handle.getVisit(visitId);
          return (await handle.getPatient(visit.patientId))?.summary;
        },
        [api, createdVisit.id] as [Api, string],
      ),
    )
    .toBe("Familiarità per diabete e ipertensione.");

  const summaryRequests: {
    patient: { summary: string; pathologies: string };
    reports: { content: string }[];
  }[] = [];
  await page.route("**/patient/summary", (route) => {
    summaryRequests.push(route.request().postDataJSON());
    return route.fulfill({
      json: { summary: "Nessuna patologia nota.", primaryConditions: [] },
    });
  });

  const section = createdReport.sections[0];
  const patient = await page.evaluate(
    async ([handle, reportId, sectionId]) => {
      await handle.updateReportSection(reportId, sectionId, "Corretto");
      return handle.refreshPatientSummary(reportId);
    },
    [api, createdReport.id, section.id] as [Api, string, string],
  );

  expect(summaryRequests).toHaveLength(1);
  // The previous summary is not fed back in; the corrected text is.
  expect(summaryRequests[0].patient).toMatchObject({
    summary: "-",
    pathologies: "-",
  });
  expect(JSON.stringify(summaryRequests[0].reports)).toContain("Corretto");
  expect(patient).toMatchObject({
    summary: "Nessuna patologia nota.",
    pathologies: [],
  });
});
