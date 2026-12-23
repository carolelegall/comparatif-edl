import { test, expect } from "./fixtures";
import { prisma } from "@/src/db";

test.describe("Accueil", () => {
  test("compteurs, filtre par statut, recherche et création", async ({ page, agence }) => {
    await agence.semer({
      adresseLogement: "12 rue des Lilas, Nantes", locataireNom: "M. Durand",
      statut: "A_TRAITER", dateSortie: new Date("2026-12-02T12:00:00Z"),
    });
    await agence.semer({
      adresseLogement: "4 avenue Foch, Rennes", locataireNom: "Mme Petit",
      statut: "EN_COURS", dateSortie: new Date("2026-11-28T12:00:00Z"),
    });
    await agence.semer({ adresseLogement: "8 quai Duguay-Trouin, Brest", locataireNom: "M. Martin", statut: "VALIDE" });

    await page.goto("/");
    await expect(page.getByRole("button", { name: agence.nom })).toBeVisible();

    const carte = (nom: string) => page.getByRole("link", { name: new RegExp(nom) });
    await expect(carte("Dossiers créés")).toContainText("1");
    await expect(carte("Dossiers en cours")).toContainText("1");
    await expect(carte("Dossiers validés")).toContainText("1");
    await expect(page.getByRole("row")).toHaveCount(4); // en-tête + 3 dossiers

    // Date limite indicative : sortie + 1 mois.
    await expect(page.getByRole("row", { name: /Lilas/ })).toContainText("02/01/2027");

    // L'info-bulle est atteignable (non masquée par le lien de ligne) et exposée aux lecteurs d'écran.
    const date = page.getByRole("row", { name: /Lilas/ }).getByTestId("date-restitution");
    await date.hover(); // échoue si un autre élément intercepte le pointeur
    await expect(date).toHaveAttribute("title", /2 mois si l'état des lieux de sortie présente des différences avec l'entrée/);
    await expect(date).toContainText("2 mois si l'état des lieux de sortie");
    // Sans date de sortie : aucune date limite.
    const sansDate = page.getByRole("row", { name: /Brest/ });
    await expect(sansDate.getByTestId("date-restitution")).toHaveCount(0);
    await expect(sansDate).not.toContainText(/\d{2}\/\d{2}\/\d{4}/);

    await carte("Dossiers en cours").click();
    await expect(page).toHaveURL(/statut=EN_COURS/);
    await expect(page.getByRole("row")).toHaveCount(2);
    await expect(page.getByRole("row", { name: /Foch/ })).toBeVisible();

    await carte("Dossiers en cours").click(); // re-clic : retire le filtre
    await expect(page).not.toHaveURL(/statut=/);
    await expect(page.getByRole("row")).toHaveCount(4);

    await page.getByPlaceholder("Rechercher une adresse, un locataire, un propriétaire…").fill("Lilas");
    await expect(page).toHaveURL(/q=Lilas/);
    await expect(page.getByRole("row")).toHaveCount(2);
    await expect(page.getByRole("row", { name: /Lilas/ })).toBeVisible();

    await page.getByRole("link", { name: "Nouveau dossier" }).first().click();
    await expect(page).toHaveURL(/\/dossiers\/nouveau$/);
  });

  test("badges d'analyse et liste vide", async ({ page, agence }) => {
    await page.goto("/");
    await expect(page.getByText("Aucun dossier pour l'instant")).toBeVisible();
    await expect(page.getByRole("link", { name: "Nouveau dossier" }).first()).toBeVisible();

    await agence.semer({ adresseLogement: "1 rue A", locataireNom: "A", analyse: "EN_COURS", analyseDebutLe: new Date() });
    await agence.semer({ adresseLogement: "2 rue B", locataireNom: "B", analyse: "ECHEC" });
    await page.goto("/");
    await expect(page.getByRole("row", { name: /rue A/ })).toContainText("Analyse en cours…");
    await expect(page.getByRole("row", { name: /rue B/ })).toContainText("Analyse impossible");
  });

  // Capture pour la revue visuelle : CAPTURE_ACCUEIL=/chemin/accueil.png npm run test:e2e -- tests/e2e/accueil.spec.ts -g capture
  test("capture de l'accueil (revue visuelle)", async ({ page, agence }) => {
    test.skip(!process.env.CAPTURE_ACCUEIL, "variable CAPTURE_ACCUEIL absente");
    await agence.semer({ adresseLogement: "12 rue des Lilas, 44000 Nantes", locataireNom: "M. Durand", proprietaireNom: "SCI Les Tilleuls", statut: "A_TRAITER", dateSortie: new Date("2026-12-02T12:00:00Z") });
    await agence.semer({ adresseLogement: "4 avenue Foch, 35000 Rennes", locataireNom: "Mme Petit", proprietaireNom: "M. Leroy", statut: "EN_COURS", dateSortie: new Date("2026-11-28T12:00:00Z") });
    await agence.semer({ adresseLogement: "8 quai Duguay-Trouin, 29200 Brest", locataireNom: "M. Martin", proprietaireNom: "Mme Garnier", statut: "VALIDE", dateSortie: new Date("2026-11-15T12:00:00Z") });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByTestId("date-heure")).not.toHaveText("");
    await page.screenshot({ path: process.env.CAPTURE_ACCUEIL, fullPage: true });
  });
});

// Captures des autres pages du menu : CAPTURE_PAGES=/dossier/ npm run test:e2e -- tests/e2e/accueil.spec.ts -g "captures des pages"
test("captures des pages du menu (revue visuelle)", async ({ page, agence }) => {
  test.skip(!process.env.CAPTURE_PAGES, "variable CAPTURE_PAGES absente");
  await agence.semer({ adresseLogement: "12 rue des Lilas, 44000 Nantes", locataireNom: "M. Durand", proprietaireNom: "SCI Les Tilleuls", statut: "VALIDE", dateSortie: new Date("2026-12-02T12:00:00Z") });
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [nom, url] of [["parametres", "/parametres"], ["compte", "/compte"], ["archives", "/archives"], ["aide", "/aide"], ["nouveau", "/dossiers/nouveau"], ["cgu", "/cgu"], ["connexion-pied", "/mentions-legales"]]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${process.env.CAPTURE_PAGES}${nom}.png`, fullPage: true });
  }
});

test("centre d'aide : rubriques, recherche sans accents, contact", async ({ page, agence }) => {
  expect(agence.id).toBeTruthy();
  await page.goto("/aide");
  await expect(page.getByRole("navigation", { name: "Rubriques" }).getByRole("link", { name: "Vétusté" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Rechercher dans l'aide" }).fill("vetuste");
  await expect(page.getByRole("status")).toContainText("réponse");
  await expect(page.getByText("Comment la vétusté est-elle calculée ?")).toBeVisible();
  await expect(page.getByText("J'ai oublié mon mot de passe")).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Rechercher dans l'aide" }).fill("zzzz");
  await expect(page.getByRole("status")).toHaveText("Aucune réponse ne correspond à votre recherche.");
  await expect(page.getByRole("link", { name: "contact@comparatif-edl.fr" })).toHaveAttribute("href", "mailto:contact@comparatif-edl.fr");
});

test("abonnement : analyses du mois ; coût de l'IA réservé aux administratrices", async ({ page, agence }) => {
  const d = await agence.semer({ adresseLogement: "1 rue Test", locataireNom: "M. Test", statut: "A_TRAITER" });
  const analyseLe = new Date();
  const base = { agenceId: agence.id, dossierId: d.id, analyseLe, modele: "claude-opus-5-5", jetonsEntree: 0, jetonsSortie: 0, dureeMs: 1 };
  await prisma.consommationIA.createMany({ data: [
    { ...base, etape: "EXTRACTION", coutMicroUsd: 400_000 },
    { ...base, etape: "EXTRACTION", coutMicroUsd: 400_000 },
    { ...base, etape: "COMPARAISON", coutMicroUsd: 200_000 },
  ] });
  // Client : le nombre d'analyses, jamais le prix de l'IA.
  await page.goto("/abonnement");
  const ligne = page.getByTestId("mois-consommation");
  await expect(ligne).toHaveCount(1);
  await expect(ligne).toContainText("1"); // une analyse
  await expect(ligne).not.toContainText("€");
  // Administratrice : le coût aussi.
  await prisma.agence.update({ where: { id: agence.id }, data: { administrateur: true } });
  await page.reload();
  await expect(ligne).toContainText("0,92 €"); // 1 $ au taux par défaut
  if (process.env.CAPTURE_PAGES) await page.screenshot({ path: `${process.env.CAPTURE_PAGES}abonnement.png`, fullPage: true });
});
