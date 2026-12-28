import path from "node:path";
import { expect, test } from "@playwright/test";
import { prisma } from "@/src/db";
import { creerAgence } from "@/src/agence/creer";
import { dernierCodePour } from "./mails";

const fixture = (n: string) => path.resolve("tests/fixtures", n);

/**
 * Parcours de bout en bout avec la vraie connexion (mot de passe + code reçu par e-mail, lu sur le serveur SMTP
 * local du harnais), IA simulée (IA_FAUSSE=1) : de la connexion jusqu'au PDF téléchargé.
 */
test("parcours complet : connexion par code, dossier, analyse, prix, validation, PDF, compteur", async ({ page }) => {
  test.setTimeout(180_000);
  const nom = `Agence Parcours ${Date.now()}`;
  const compte = await creerAgence(nom, `parcours-${Date.now()}@example.test`);
  try {
    // 1. Connexion : mot de passe, puis code à 6 chiffres reçu par e-mail.
    await page.goto("/connexion");
    await page.getByLabel("Adresse e-mail").fill(compte.email);
    await page.getByLabel("Mot de passe").fill(compte.motDePasse);
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.waitForURL("**/verification");
    await expect.poll(() => dernierCodePour(compte.email), { timeout: 20_000 }).toMatch(/^\d{6}$/);
    await page.getByLabel("Code").fill(dernierCodePour(compte.email)!);
    await page.getByRole("button", { name: "Valider" }).click();
    await expect(page.getByRole("button", { name: nom })).toBeVisible();
    await expect(page.getByText("Aucun dossier pour l'instant")).toBeVisible();

    // 2. Création du dossier avec les deux états des lieux.
    await page.getByRole("link", { name: "Nouveau dossier" }).first().click();
    await page.getByLabel("État des lieux d'entrée").setInputFiles(fixture("edl-entree.pdf"));
    await page.getByLabel("État des lieux de sortie").setInputFiles(fixture("edl-sortie.pdf"));
    await page.getByRole("button", { name: "Lancer l'analyse" }).click();

    // 3. Analyse (IA simulée) puis ouverture du dossier.
    await page.waitForURL(/\/dossiers\/(?!nouveau)[^/]+$/, { timeout: 90_000 });
    await expect(page.getByTestId("ligne").first()).toBeVisible();

    // 4. Modification d'un prix.
    const ligne = page.getByTestId("ligne").first();
    await ligne.getByRole("button", { name: /^Prix unitaire TTC/ }).click();
    const champ = ligne.getByRole("textbox", { name: "Prix unitaire TTC" });
    await champ.fill("77,00");
    await champ.press("Enter");
    await expect(ligne.getByRole("button", { name: /^Prix unitaire TTC/ })).toContainText("77,00");
    await expect(ligne).toContainText("Modifié");

    // 5. Validation.
    await page.getByRole("button", { name: "Valider le dossier" }).click();
    await expect(page.getByTestId("statut")).toHaveText("Validé");

    // 6. PDF téléchargé.
    const [telechargement] = await Promise.all([
      page.waitForEvent("download", { timeout: 90_000 }),
      page.getByRole("button", { name: "Télécharger le PDF" }).click(),
    ]);
    const flux = await telechargement.createReadStream();
    const morceaux: Buffer[] = [];
    for await (const m of flux) morceaux.push(m as Buffer);
    const pdf = Buffer.concat(morceaux);
    expect(pdf.length).toBeGreaterThan(0);
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");

    // 7. Retour à l'accueil : un dossier validé.
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Dossiers validés/ })).toContainText("1");
  } finally {
    await prisma.agence.delete({ where: { id: compte.id } }).catch(() => undefined);
  }
});
