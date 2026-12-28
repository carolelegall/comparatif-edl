import { test, expect } from "./fixtures";

test.describe("Textes juridiques", () => {
  test("lisibles sans connexion, liens depuis la page de connexion, informations manquantes surlignées", async ({ page }) => {
    await page.goto("/connexion");
    const liens = page.getByRole("navigation", { name: "Informations légales" });
    await liens.getByRole("link", { name: "Mentions légales" }).click();
    await expect(page).toHaveURL(/\/mentions-legales$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mentions légales" })).toBeVisible();
    await expect(page.getByText("OVH SAS, 2 rue Kellermann")).toBeVisible();
    await expect(page.getByText("Entrepreneur individuel (micro-entreprise)")).toBeVisible();
    await expect(page.locator("mark")).toHaveCount(0);

    for (const [url, titre] of [["/cgu", "Conditions générales d'utilisation"], ["/confidentialite", "Politique de confidentialité"]]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1, name: titre })).toBeVisible();
    }
    await expect(page.getByText(/Anthropic PBC/)).toBeVisible();
  });

  test("depuis l'application : le lien CGU du menu ouvre les conditions", async ({ page, agence }) => {
    expect(agence.id).toBeTruthy();
    await page.goto("/");
    await page.getByRole("link", { name: "CGU" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Conditions générales d'utilisation" })).toBeVisible();
  });
});
