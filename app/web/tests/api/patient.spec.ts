import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
  await clearLocalStorage(page);
});

test("can get patient it by id", async ({ page }) => {
  const api = await getApiHandle(page);
  const newPatient = {
    fiscalCode: "RSSMRA85M01H501U",
    name: "Mario",
    surname: "Rossi",
  };

  const createdPatient = await page.evaluate(
    ([api, newPatient]) => {
      return api.createPatient(newPatient);
    },
    [api, newPatient] as [Api, typeof newPatient],
  );

  expect(createdPatient).toBeDefined();

  const fetchedPatient = await page.evaluate(
    ([api, patientId]) => {
      return api.getPatient(patientId);
    },
    [api, createdPatient.id] as [Api, string],
  );

  expect(fetchedPatient).toBeDefined();
  expect(createdPatient).toMatchObject(fetchedPatient!);
});

test("can get patient by fiscal code", async ({ page }) => {
  const api = await getApiHandle(page);
  const newPatient = {
    fiscalCode: "RSSMRA85M01H501U",
    name: "Mario",
    surname: "Rossi",
  };

  // Create a new patient
  await page.evaluate(
    ([api, newPatient]) => {
      return api.createPatient(newPatient);
    },
    [api, newPatient] as [Api, typeof newPatient],
  );

  const patientByFiscalCode = await page.evaluate(
    ([api, fiscalCode]) => {
      return api.getPatientByFiscalCode(fiscalCode);
    },
    [api, newPatient.fiscalCode] as [Api, string],
  );

  expect(patientByFiscalCode).toBeDefined();
  expect(patientByFiscalCode).toMatchObject(newPatient);
});

test("can get patient summary from storage", async ({ page }) => {
  const api = await getApiHandle(page);
  const newPatient = {
    fiscalCode: "RSSMRA85M01H501U",
    name: "Mario",
    surname: "Rossi",
    summary: "Patient summary from storage",
    pathologies: ["Hypertension", "Diabetes"],
  };

  // Create a new patient
  const createdPatient = await page.evaluate(
    ([api, newPatient]) => {
      return api.createPatient(newPatient);
    },
    [api, newPatient] as [Api, typeof newPatient],
  );

  // Call getPatientSummary
  const patientSummary = await page.evaluate(
    ([api, createdPatient]) => {
      return api.getPatientSummary(createdPatient.id, []);
    },
    [api, createdPatient] as [Api, typeof createdPatient],
  );

  expect(patientSummary).toBeDefined();
  expect(patientSummary).toMatchObject({
    summary: newPatient.summary,
    pathologies: newPatient.pathologies,
  });
});

test("can get patient summary from processor", async ({ page }) => {
  const api = await getApiHandle(page);
  const newPatient = {
    fiscalCode: "RSSMRA85M01H501U",
    name: "Mario",
    surname: "Rossi",
  };

  // Create a new patient
  const createdPatient = await page.evaluate(
    ([api, newPatient]) => {
      return api.createPatient(newPatient);
    },
    [api, newPatient] as [Api, typeof newPatient],
  );

  // Call getPatientSummary
  test.setTimeout(10_000); // increase timeout for this test as it may take longer
  const patientSummary = await page.evaluate(
    ([api, createdPatient]) => {
      return api.getPatientSummary(createdPatient.id, []);
    },
    [api, createdPatient] as [Api, typeof createdPatient],
  );

  expect(patientSummary).toBeDefined();
  expect(patientSummary).toMatchObject({
    summary: expect.any(String),
    pathologies: expect.any(Array),
  });
});

test("can get all patients", async ({ page }) => {
  const api = await getApiHandle(page);
  const patientPayloads = [
    {
      fiscalCode: "RDRTLS11L41G202H",
      name: "ETHEL ESTEFANIA",
      surname: "RODRIGUEZ TAPIA",
    },
    {
      fiscalCode: "VRDLGI88A01F205X",
      name: "LUIGI",
      surname: "VERDI",
    },
    {
      fiscalCode: "BNCLNZ99C01H501Y",
      name: "LUCA",
      surname: "BIANCHI",
    },
  ];
  for (const payload of patientPayloads) {
    await page.evaluate(
      ([handle, payload]) => {
        return handle.createPatient(payload);
      },
      [api, payload] as [Api, typeof payload],
    );
  }
  const patients = await page.evaluate(
    ([handle]) => {
      return handle.getAllPatients();
    },
    [api] as [Api],
  );
  expect(patients.length).toBe(patientPayloads.length);
});
