import { expect, test } from "@playwright/test";
import { creerAgence } from "@/src/agence/creer";
import { prisma } from "@/src/db";
import { dernierCodePour, dernierJetonReinitialisationPour } from "./mails";

/** Mot de passe oublié de bout en bout (lien reçu par e-mail sur le serveur SMTP local), puis changement dans Mon compte. */
test("mot de passe oublié, puis changement de mot de passe dans Mon compte", async ({ page }) => {
  test.setTimeout(120_000);
  const compte = await creerAgence(`Agence MDP ${Date.now()}`, `mdp-${Date.now()}@example.test`);
  const nouveau = "un-nouveau-mot-de-passe-42";
  const autre = "encore-un-autre-mot-de-passe-42";
  const seConnecter = async (motDePasse: string) => {
    await page.goto("/connexion");
    await page.getByLabel("Adresse e-mail").fill(compte.email);
    await page.getByLabel("Mot de passe").fill(motDePasse);
    await page.getByRole("button", { name: "Continuer" }).click();
  };
  try {
    // 1. Demande depuis la page de connexion.
    await page.goto("/connexion");
    await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
    await page.waitForURL("**/mot-de-passe-oublie");
    await page.getByLabel("Adresse e-mail").fill(compte.email);
    await page.getByRole("button", { name: "Envoyer le lien" }).click();
    await expect(page.getByRole("status")).toContainText("Si cette adresse correspond à un compte");
    await expect.poll(() => dernierJetonReinitialisationPour(compte.email), { timeout: 20_000 }).not.toBeNull();
    const jeton = dernierJetonReinitialisationPour(compte.email)!;

    // 2. Nouveau mot de passe (confirmation différente refusée).
    await page.goto(`/reinitialisation?jeton=${encodeURIComponent(jeton)}`);
    await page.getByLabel("Nouveau mot de passe").fill(nouveau);
    await page.getByLabel("Confirmer le mot de passe").fill(nouveau + "x");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Les deux mots de passe ne sont pas identiques.");
    await page.getByLabel("Confirmer le mot de passe").fill(nouveau);
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status")).toContainText("Votre mot de passe est changé");

    // 3. Le lien ne sert qu'une fois ; l'ancien mot de passe ne marche plus, le nouveau oui.
    await page.goto(`/reinitialisation?jeton=${encodeURIComponent(jeton)}`);
    await expect(page.getByRole("heading", { name: "Lien expiré" })).toBeVisible();
    await seConnecter(compte.motDePasse);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Identifiants incorrects.");
    await seConnecter(nouveau);
    await page.waitForURL("**/verification");
    await expect.poll(() => dernierCodePour(compte.email), { timeout: 20_000 }).toMatch(/^\d{6}$/);
    await page.getByLabel("Code").fill(dernierCodePour(compte.email)!);
    await page.getByRole("button", { name: "Valider" }).click();
    await expect(page.getByRole("heading", { name: "Bonjour, bienvenue sur chiffrEDL" })).toBeVisible();

    // 4. Changement dans Mon compte.
    await page.goto("/compte");
    await page.getByLabel("Mot de passe actuel").fill("pas-le-bon-mot-de-passe");
    await page.getByLabel(/^Nouveau mot de passe/).fill(autre);
    await page.getByLabel("Confirmer le nouveau mot de passe").fill(autre);
    await page.getByRole("button", { name: "Changer le mot de passe" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Le mot de passe actuel est incorrect.");
    await page.getByLabel("Mot de passe actuel").fill(nouveau);
    await page.getByRole("button", { name: "Changer le mot de passe" }).click();
    await expect(page.getByRole("status")).toContainText("Mot de passe changé");
    await page.reload(); // la session en cours reste ouverte
    await expect(page.getByRole("heading", { name: "Mon compte" })).toBeVisible();
  } finally {
    await prisma.agence.delete({ where: { id: compte.id } }).catch(() => {});
  }
});
