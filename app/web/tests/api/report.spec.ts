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
        fiscalCode: "RDRTLS11L41G202H",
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

  // get patient record and see if summary is updated
  const fetchedPatient = await page.evaluate(
    ([handle, visit]) => {
      return handle.getPatient(visit.patientId);
    },
    [api, fetchedVisit] as [Api, typeof fetchedVisit],
  );
  expect(fetchedPatient).toMatchObject({
    summary: "Familiarità per diabete e ipertensione.",
    pathologies: ["Esiti di appendicectomia"],
  });
});

test("stores the backend's report text as the report content", async ({
  page,
}) => {
  // Known bug: the backend answers `report`, the provider passes it through
  // without mapping it to `content`, so the stored content is undefined.
  // Fixed by #131 (fix/report-contract); drop this annotation once merged.
  test.fail();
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
