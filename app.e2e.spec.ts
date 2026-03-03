import { expect, test } from "@playwright/test";

test("mobile/desktop: core tabs are visible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Account anlegen")).toBeVisible();

  const stamp = Date.now();
  await page.getByLabel("E-Mail").fill(`e2e-${stamp}@example.com`);
  await page.getByLabel("Passwort").fill("Password123");
  await page.getByRole("button", { name: "Registrieren" }).click();

  await expect(page.getByRole("link", { name: "Übersicht" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Fahrten" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dokumente" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Statistik" })).toBeVisible();
});
