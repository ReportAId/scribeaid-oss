import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");

  // Set current doctor
  const api = await getApiHandle(page);
  await page.evaluate(async (handle: Api) => {
    const doctor = await handle.createDoctor({
      name: "John",
      surname: "Doe",
      email: "john@doe.com",
      specialty: "Neurology",
    });
    await handle.setCurrentDoctor(doctor);
  }, api);
});

test.afterEach(async ({ page }) => {
  await clearLocalStorage(page);
});

test("can create a visit", async ({ page }) => {
  const visitPayload = {
    fiscalCode: "RDRTLS11L41G202H",
    templateId: "default_0",
  };

  const api = await getApiHandle(page);
  const createdVisit = await page.evaluate(
    ([handle, visit]) => {
      return handle.createVisit(visit);
    },
    [api, visitPayload] as [Api, typeof visitPayload],
  );

  expect(createdVisit).toMatchObject({
    id: expect.any(String),
    doctorId: expect.any(String),
    patientId: expect.any(String),
    templateId: visitPayload.templateId,
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
  });
  expect(createdVisit.id).toBeDefined();
  expect(createdVisit.createdAt).toBeDefined();
});

test("can get a visit by id", async ({ page }) => {
  const api = await getApiHandle(page);

  const visitData = {
    fiscalCode: "RDRTLS11L41G202H",
    firstName: "ETHEL ESTEFANIA",
    lastName: "RODRIGUEZ TAPIA",
  };

  const createdVisit = await page.evaluate(
    ([handle, visit]) => {
      return handle.createVisit(visit);
    },
    [api, visitData] as [Api, typeof visitData],
  );

  // Then retrieve it
  const retrievedVisit = await page.evaluate(
    ([handle, visitId]) => {
      return handle.getVisit(visitId);
    },
    [api, createdVisit.id] as [Api, string],
  );

  expect(retrievedVisit).toEqual(createdVisit);
});

test("can get visits by template id", async ({ page }) => {
  const api = await getApiHandle(page);

  // Create patient
  const patient = await page.evaluate((handle: Api) => {
    return handle.createPatient({
      fiscalCode: "RDRTLS11L41G202H",
      name: "ETHEL ESTEFANIA",
      surname: "RODRIGUEZ TAPIA",
    });
  }, api);

  // Create two templates
  const [template1, template2] = await page.evaluate(async (handle: Api) => {
    const createTemplate = (name: string) => {
      return handle.createTemplate({
        name,
        sections: [],
      });
    };
    return [
      await createTemplate("Template 1"),
      await createTemplate("Template 2"),
    ];
  }, api);
  console.log("Created templates:", template1, template2);

  // Create two visits with different templates
  const [_visit1, _visit2] = await page.evaluate(
    async ([handle, patient, template1, template2]) => {
      const createVisit = (templateId: string) => {
        return handle.createVisit({
          fiscalCode: patient.fiscalCode,
          templateId,
        });
      };
      return [await createVisit(template1.id), await createVisit(template2.id)];
    },
    [api, patient, template1, template2] as [
      Api,
      typeof patient,
      typeof template1,
      typeof template2,
    ],
  );

  // Retrieve visits by template id
  const [visitsForTemplate1, visitsForTemplate2] = await page.evaluate(
    ([handle, template1Id, template2Id]) => {
      const listVisitsByTemplate = (templateId: string) => {
        return handle.listVisits({ templateId });
      };
      return Promise.all([
        listVisitsByTemplate(template1Id),
        listVisitsByTemplate(template2Id),
      ]);
    },
    [api, template1.id, template2.id] as [Api, string, string],
  );

  expect(visitsForTemplate1.length).toBe(1);
  expect(visitsForTemplate2.length).toBe(1);

  expect(visitsForTemplate1[0]).toMatchObject({
    templateInfo: { id: template1.id },
  });
  expect(visitsForTemplate2[0]).toMatchObject({
    templateInfo: { id: template2.id },
  });
});

// test("can get visits by date range", async ({ page }) => {
//   // Create patient
//   const patientPayload = {
//     fiscalCode: "RDRTLS11L41G202H",
//     name: "ETHEL ESTEFANIA",
//     surname: "RODRIGUEZ TAPIA",
//   };
//   await page.evaluate(
//     ([handle, payload]) => {
//       return handle.createPatient(payload);
//     },
//     [await getApiHandle(page), patientPayload] as [Api, typeof patientPayload],
//   );
//
//   const visitPayload = {
//     fiscalCode: patientPayload.fiscalCode,
//     templateId: "default_0",
//   };
//
//   const year2023 = "2023-01-01T10:00:00";
//   const year2024 = "2024-01-01T10:00:00";
//
//   const api = await getApiHandle(page);
//
//   for (const timestamp of [year2023, year2024]) {
//     await page.clock.setFixedTime(new Date(timestamp));
//     await page.evaluate(
//       ([handle, payload]) => {
//         return handle.createVisit(payload);
//       },
//       [api, visitPayload] as [Api, typeof visitPayload],
//     );
//   }
//
//   const allVisits = await page.evaluate(
//     ([handle]) => {
//       return handle.listVisits();
//     },
//     [api] as [Api],
//   );
//
//   expect(allVisits.length).toBe(2);
//
//   const visits2023 = await page.evaluate((handle: Api) => {
//     return handle.listVisits({
//       dateFrom: "2023-01-01",
//       dateTo: "2023-12-31",
//     });
//   }, api);
//
//   expect(visits2023.length).toBe(1);
//
//   const visits2024 = await page.evaluate((handle: Api) => {
//     return handle.listVisits({
//       dateFrom: "2024-01-01",
//       dateTo: "2024-12-31",
//     });
//   }, api);
//
//   expect(visits2024.length).toBe(1);
//   expect(visits2024[0].id).not.toBe(visits2023[0].id);
// });

test("keeps patients without an email apart by fiscal code", async ({
  page,
}) => {
  const api = await getApiHandle(page);
  const patientIds = await page.evaluate(async (handle: Api) => {
    const first = await handle.createVisit({ fiscalCode: "RDRTLS11L41G202H" });
    const second = await handle.createVisit({ fiscalCode: "RSSMRA80A01H501U" });
    const again = await handle.createVisit({ fiscalCode: "rdrtls11l41g202h" });
    return [first.patientId, second.patientId, again.patientId];
  }, api);
  expect(patientIds[0]).not.toBe(patientIds[1]);
  expect(patientIds[2]).toBe(patientIds[0]);
});

test("still finds the patient by email", async ({ page }) => {
  const api = await getApiHandle(page);
  const patientIds = await page.evaluate(async (handle: Api) => {
    const first = await handle.createVisit({ email: "anna@example.com" });
    const again = await handle.createVisit({ email: "anna@example.com" });
    return [first.patientId, again.patientId];
  }, api);
  expect(patientIds[1]).toBe(patientIds[0]);
});

test("refuses a visit without email or fiscal code", async ({ page }) => {
  const api = await getApiHandle(page);
  const error = await page.evaluate(async (handle: Api) => {
    try {
      await handle.createVisit({ email: " ", fiscalCode: null });
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }, api);
  expect(error).toContain("codice fiscale");
});
