import { test, expect } from "@playwright/test";
import { clearLocalStorage, getApiHandle } from "./utils";
import { Api } from "shared-types";

test.beforeEach(async ({ page }) => {
  // runs before each test and navigates to the app
  await page.goto("http://localhost:3001/");
});

test.afterEach(async ({ page }) => {
  await clearLocalStorage(page);
});

test("has default data for current doctor", async ({ page }) => {
  const api = await getApiHandle(page);
  const data = await page.evaluate((handle: Api) => {
    return handle.getCurrentDoctor();
  }, api);

  expect(data).toMatchObject({
    name: "Eric",
    surname: "Topol",
    email: "eric.topol@example.com",
    specialty: "Medicina Generale",
  });
});

test("can create a doctor and find by email", async ({ page }) => {
  const api = await getApiHandle(page);
  const newDoctor = {
    name: "Alice",
    surname: "Smith",
    email: "",
    specialty: "Cardiology",
  };
  const data = await page.evaluate(
    ([handle, doctor]) => {
      return handle.createDoctor(doctor);
    },
    [api, newDoctor] as [Api, typeof newDoctor],
  );
  expect(data).toMatchObject(newDoctor);
  const fetchedDoctor = await page.evaluate(
    ([handle, email]) => {
      return handle.getDoctorByEmail(email); // TODO: create a getDoctorById method and use it here
    },
    [api, data.email] as [Api, string],
  );
  expect(fetchedDoctor).toEqual(data);
});

test("can set current doctor", async ({ page }) => {
  const api = await getApiHandle(page);
  const newDoctor = {
    name: "Bob",
    surname: "Johnson",
    email: "",
    specialty: "Dermatology",
  };
  // Create a new doctor
  const createdDoctor = await page.evaluate(
    ([handle, doctor]) => {
      return handle.createDoctor(doctor);
    },
    [api, newDoctor] as [Api, typeof newDoctor],
  );
  expect(createdDoctor).toMatchObject(newDoctor);

  // Set the created doctor as the current doctor
  await page.evaluate(
    ([handle, doctor]) => {
      return handle.setCurrentDoctor(doctor);
    },
    [api, createdDoctor] as [Api, typeof createdDoctor],
  );
  const currentDoctor = await page.evaluate((handle: Api) => {
    return handle.getCurrentDoctor();
  }, api);
  expect(currentDoctor).toEqual(createdDoctor);
});

test("can set current doctor email", async ({ page }) => {
  const api = await getApiHandle(page);
  const newEmail = "foo@bar.com";

  // create a new doctor with empty email
  const createdDoctor = await page.evaluate(
    ([handle]) => {
      return handle.createDoctor({
        name: "Empty",
        surname: "Email",
        email: "",
        specialty: "Neurology",
      });
    },
    [api] as [Api],
  );
  expect(createdDoctor.email).toBe("");

  // set the created doctor as current
  await page.evaluate(
    ([handle, doctor]) => {
      return handle.setCurrentDoctor(doctor);
    },
    [api, createdDoctor] as [Api, typeof createdDoctor],
  );

  // set email for current doctor
  await page.evaluate(
    ([handle, email]) => {
      return handle.setCurrentDoctorEmail(email);
    },
    [api, newEmail] as [Api, string],
  );

  const currentDoctor = await page.evaluate((handle: Api) => {
    return handle.getCurrentDoctor();
  }, api);

  expect(currentDoctor).toMatchObject({
    ...createdDoctor,
    email: newEmail,
  });
});

test("throws error when doctor by email not found", async ({ page }) => {
  const api = await getApiHandle(page);
  const nonExistentEmail = "foo@doctor.com";

  const error = await page.evaluate(
    async ([handle, email]) => {
      try {
        return await handle.getDoctorByEmail(email);
      } catch (e) {
        console.log("Error caught in test:", e);
        return e;
      }
    },
    [api, nonExistentEmail] as [Api, string],
  );

  expect(error).toBeInstanceOf(Error);
});
