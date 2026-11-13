import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api, TemplateData } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
});

test.afterEach(async ({ page }) => {
  // Clear local storage after each test to ensure test isolation
  await clearLocalStorage(page);
});

test("can create template", async ({ page }) => {
  const api = await getApiHandle(page);

  // Grab demo sections from the api as the app would
  const demoSections = await page.evaluate(
    (handle: Api) => handle.getTemplateSections(),
    api,
  );

  const newTemplate = {
    name: "Test Template",
    sections: demoSections,
  };

  // Execute the method in the browser context
  const createdTemplate = await page.evaluate(
    ([handle, template]) => handle.createTemplate(template),
    [api, newTemplate] as [Api, typeof newTemplate],
  );
  console.log("Created Template:", createdTemplate);

  expect(createdTemplate).toEqual(
    expect.objectContaining({
      id: expect.any(String),
      name: newTemplate.name,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      sections: expect.arrayContaining([
        expect.objectContaining({
          title: expect.any(String),
          description: expect.any(String),
          order: expect.any(Number),
          group: expect.any(String),
        }),
      ]),
    }),
  );
});

test("can get template by id", async ({ page }) => {
  const api = await getApiHandle(page);
  const newTemplate: Partial<TemplateData> = {
    name: "Test Template",
  };

  // Create a new template first
  const createdTemplate = await page.evaluate(
    ([handle, template]) => handle.createTemplate(template),
    [api, newTemplate],
  );

  // Now fetch the template by its ID
  const fetchedTemplate = await page.evaluate(
    ([handle, id]) => handle.getTemplateById(id),
    [api, createdTemplate.id],
  );

  expect(fetchedTemplate).toEqual(createdTemplate);
});

test("getting non-existent template by id throws error", async ({ page }) => {
  const api = await getApiHandle(page);
  const nonExistentId = "non-existent-id";

  // Attempt to fetch a template with a non-existent ID
  const error = await page.evaluate(
    async ([handle, id]) => {
      try {
        return await handle.getTemplateById(id);
      } catch (e) {
        return e;
      }
    },
    [api, nonExistentId],
  );

  expect(error).toBeInstanceOf(Error);
});

test("can get all templates", async ({ page }) => {
  const api = await getApiHandle(page);
  const templatesToCreate = [
    { name: "Template 1", sections: [] },
    { name: "Template 2", sections: [] },
  ];

  // Create multiple templates
  for (const template of templatesToCreate) {
    await page.evaluate(([handle, temp]) => handle.createTemplate(temp), [
      api,
      template,
    ] as [Api, typeof template]);
  }

  // Fetch all templates
  const allTemplates = await page.evaluate(
    (handle: Api) => handle.getTemplates(),
    api,
  );

  expect(allTemplates.length).toBeGreaterThanOrEqual(templatesToCreate.length);
  for (const template of templatesToCreate) {
    expect(allTemplates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: template.name }),
      ]),
    );
  }
});

test("can get template sections", async ({ page }) => {
  const api = await getApiHandle(page);

  // Without a group, the whole section catalogue (group "all") is returned
  const defaultSections = await page.evaluate(
    (handle: Api) => handle.getTemplateSections(),
    api,
  );

  expect(defaultSections.length).toBeGreaterThan(0);
  for (const section of defaultSections) {
    expect(section).toMatchObject({
      id: expect.any(String),
      title: expect.any(String),
      order: expect.any(Number),
      group: "all",
    });
  }

  const byGroup = await page.evaluate(
    ([handle, group]) => handle.getTemplateSections(group),
    [api, "all"] as [Api, string],
  );
  expect(byGroup).toEqual(defaultSections);

  const unknownGroup = await page.evaluate(
    ([handle, group]) => handle.getTemplateSections(group),
    [api, "no-such-group"] as [Api, string],
  );
  expect(unknownGroup).toEqual([]);
});
