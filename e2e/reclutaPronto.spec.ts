import { test, expect } from "./fixtures";

test.use({ uiLocale: "default" });

test("Spanish login and vacancies", async ({ page, createSales }) => {
  await createSales({
    administrator: true,
    email: "john@doe.com",
    first_name: "John",
    last_name: "Doe",
    password: "password",
  });

  await page.goto("/");

  await expect(page).toHaveTitle(/Recluta Pronto/);

  await page.getByLabel(/Correo electr\u00f3nico/).fill("john@doe.com");
  await page.getByLabel(/^Contrase\u00f1a\s*\*?$/).fill("password");
  await page
    .getByRole("button", {
      name: "Iniciar sesi\u00f3n",
      exact: true,
    })
    .click();

  await page
    .getByRole("link", {
      name: "Vacantes",
      exact: true,
    })
    .click();

  await expect(
    page.getByRole("heading", {
      name: "Vacantes",
      exact: true,
    }),
  ).toBeVisible();

  await expect(
    page.getByText("0 vacantes", {
      exact: true,
    }),
  ).toBeVisible();
});
