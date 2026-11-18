import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
});

test.afterEach(async ({ page }) => {
  // Clear local storage after each test to ensure test isolation
  await clearLocalStorage(page);
});

test("has default data for app config", async ({ page }) => {
  const api = await getApiHandle(page);
  const data = await page.evaluate((handle: Api) => handle.getAppConfig(), api);
  expect(data).toEqual(
    expect.objectContaining({
      greetingTemplate: expect.any(String),
    }),
  );
});

test("can update app config", async ({ page }) => {
  const newGreeting = "Hello, Test!";
  const api = await getApiHandle(page);

  // Execute the method in the browser context
  await page.evaluate(
    ([handle, greeting]) => {
      handle.setAppConfig({ greetingTemplate: greeting });
    },
    [api, newGreeting],
  );

  // Verify the change
  const updatedConfig = await page.evaluate(
    (handle: Api) => handle.getAppConfig(),
    api,
  );

  expect(updatedConfig.greetingTemplate).toBe(newGreeting);
});

test("defaults to email identification with explicit consent", async ({
  page,
}) => {
  const api = await getApiHandle(page);
  const config = await page.evaluate(
    (handle: Api) => handle.getAppConfig(),
    api,
  );
  expect(config.patientIdentifier).toBe("email");
  expect(config.requireConsent).toBe(true);
});

test("saves the visit settings without touching the rest", async ({ page }) => {
  const api = await getApiHandle(page);
  await page.evaluate(async (handle: Api) => {
    await handle.setAppConfig({ greetingTemplate: "Ciao" });
    await handle.setAppConfig({
      patientIdentifier: "fiscalCode",
      requireConsent: false,
    });
  }, api);
  const config = await page.evaluate(
    (handle: Api) => handle.getAppConfig(),
    api,
  );
  expect(config).toMatchObject({
    greetingTemplate: "Ciao",
    patientIdentifier: "fiscalCode",
    requireConsent: false,
  });
});

test("keeps a config saved before the visit settings existed", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem(
      "appConfig",
      JSON.stringify({
        greetingTemplate: "Salve",
        doctorFirstName: "Eric",
        doctorLastName: "Topol",
        doctorEmail: "eric@example.com",
      }),
    ),
  );
  const api = await getApiHandle(page);
  const config = await page.evaluate(
    (handle: Api) => handle.getAppConfig(),
    api,
  );
  expect(config).toMatchObject({
    greetingTemplate: "Salve",
    doctorLastName: "Topol",
    isConfigured: true,
    patientIdentifier: "email",
    requireConsent: true,
    reportHeader: "",
  });
});

test("saves the report header with the other settings", async ({ page }) => {
  const api = await getApiHandle(page);
  const header = "Dott. Eric Topol\nCardiologia\nVia Roma 1, Milano";
  await page.evaluate(
    async ([handle, header]) => {
      await handle.setAppConfig({ greetingTemplate: "Ciao" });
      await handle.setAppConfig({ reportHeader: header });
    },
    [api, header] as [Api, string],
  );
  const config = await page.evaluate(
    (handle: Api) => handle.getAppConfig(),
    api,
  );
  expect(config).toMatchObject({
    greetingTemplate: "Ciao",
    reportHeader: header,
  });
});
