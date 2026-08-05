import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api, TemplateStructure } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
  await clearLocalStorage(page);
});

test("can update visit, create report and update patient", async ({ page }) => {
  const api = await getApiHandle(page);
  const templateStructure: TemplateStructure = {
    source: "custom",
    templateId: null,
    sections: [
      {
        title: "Anamnesi",
        description:
          "Deve sempre essere presente anche se non specificata nella conversazione. Allergie, anamnesi familiare, anamnesi fisiologica, pregressi interventi chirurgici.",
        order: 1,
      },
    ],
  };

  const createdVisit = await page.evaluate(
    async ([handle, templateStructure]) => {
      return await handle.createVisit({
        doctorId: "dottore-rossi-id",
        fiscalCode: "RDRTLS11L41G202H",
        visitType: "first-visit",
        templateStructure,
      });
    },
    [api, templateStructure] as [Api, TemplateStructure],
  );

  expect(createdVisit).toBeDefined();

  const createdReport = await page.evaluate(
    async ([handle, visit]) => {
      return handle.updateVisitAndCreateReport({
        visitId: visit.id,
        recordingUrl: null,
        transcription:
          "Sono un ragazzo di 30 anni, non ho allergie conosciute, nella mia famiglia ci sono casi di diabete e ipertensione. Ho subito un intervento di appendicectomia a 10 anni.",
      });
    },
    [api, createdVisit] as [Api, typeof createdVisit],
  );

  expect(createdReport).toBeDefined();
  expect(createdReport).toMatchObject({
    visitId: createdVisit.id,
    content: expect.any(String),
  });

  // get visit record and see if transcription is there
  const fetchedVisit = await page.evaluate(
    ([handle, visitId]) => {
      return handle.getVisit(visitId);
    },
    [api, createdVisit.id] as [Api, string],
  );
  expect(fetchedVisit).toBeDefined();
  expect(fetchedVisit).toMatchObject({
    transcription: expect.any(String),
  });

  // get patient record and see if summary is updated
  const fetchedPatient = await page.evaluate(
    ([handle, visit]) => {
      return handle.getPatient(visit.patientId);
    },
    [api, fetchedVisit] as [Api, typeof fetchedVisit],
  );

  expect(fetchedPatient).toBeDefined();
  expect(fetchedPatient).toMatchObject({
    summary: expect.any(String),
    pathologies: expect.any(Array),
  });
});

test("get pdf report", async ({ page }) => {
  const api = await getApiHandle(page);
  const templateStructure: TemplateStructure = {
    source: "custom",
    templateId: null,
    sections: [
      {
        title: "Section 1",
        description: "Description for section 1",
        order: 1,
      },
    ],
  };

  const createdVisit = await page.evaluate(
    async ([handle, templateStructure]) => {
      return await handle.createVisit({
        doctorId: "dottore-rossi-id",
        fiscalCode: "RDRTLS11L41G202H",
        visitType: "first-visit",
        templateStructure,
      });
    },
    [api, templateStructure] as [Api, TemplateStructure],
  );

  const createdReport = await page.evaluate(
    async ([handle, visit]) => {
      return handle.updateVisitAndCreateReport({
        visitId: visit.id,
        recordingUrl: null,
        transcription: "Lorem ipsum",
      });
    },
    [api, createdVisit] as [Api, typeof createdVisit],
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
