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
