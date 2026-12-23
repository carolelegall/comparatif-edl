import { test, expect } from "./fixtures";

test("lignes ajoutées : visibles en revenant dans le dossier (lien puis retour navigateur)", async ({ page, agence }) => {
  const d = await agence.semerDetaille();
  await page.goto(`/dossiers/${d.id}`);
  await page.getByRole("button", { name: "+ Ajouter une pièce" }).click();
  await page.getByLabel("Pièce", { exact: true }).selectOption("Entrée");
  await page.getByRole("button", { name: "Créer la pièce" }).click();
  await expect(page.getByTestId("ligne")).toHaveCount(5);
  await page.getByRole("link", { name: "Dossiers" }).first().click();
  await page.waitForURL("**/");
  await page.goBack();
  await expect(page.getByTestId("ligne")).toHaveCount(5);
  await page.getByRole("link", { name: "Tableau de bord" }).first().click();
  await page.waitForURL("**/");
  await page.getByRole("link", { name: /12 rue des Lilas/ }).first().click();
  await expect(page.getByTestId("ligne")).toHaveCount(5);
});
