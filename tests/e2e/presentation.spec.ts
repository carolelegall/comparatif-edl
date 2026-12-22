import { test, expect } from "@playwright/test";

test("visiteur non connecté : la page de présentation, puis la connexion", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/presentation$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("chiffrage de vos états des lieux");
  await expect(page.getByRole("heading", { name: "Comment ça marche" })).toBeVisible();
  await expect(page.locator("ol > li")).toHaveCount(4);
  await expect(page.getByRole("link", { name: "Demander mon essai gratuit" }).first()).toHaveAttribute("href", /^mailto:contact@comparatif-edl\.fr/);
  if (process.env.CAPTURE_PRESENTATION) {
    await page.screenshot({ path: `${process.env.CAPTURE_PRESENTATION}/presentation-ordi.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${process.env.CAPTURE_PRESENTATION}/presentation-mobile.png`, fullPage: true });
  }
  await page.getByRole("link", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
});
