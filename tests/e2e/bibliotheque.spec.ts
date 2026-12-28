import { prisma } from "@/src/db";
import { test, expect } from "./fixtures";

test.describe("Bibliothèque de prix", () => {
  test("agence : remplacer un prix, le rétablir, ajouter et supprimer un poste ; pas d'accès à l'administration", async ({ page, agence }) => {
    await page.goto("/bibliotheque");
    await page.getByRole("searchbox", { name: "Rechercher un poste" }).fill("menage a l heure");
    const ligne = page.getByTestId("poste").filter({ hasText: /Ménage/i }).first();
    await expect(ligne).toBeVisible();
    const libelle = (await ligne.locator("p").first().textContent())!;
    await ligne.getByRole("button", { name: /^Modifier le prix/ }).click();
    await ligne.getByRole("textbox", { name: /^Prix/ }).fill("37,50");
    await page.keyboard.press("Enter");
    await expect(ligne).toContainText("37,50 €");
    await expect(ligne).toContainText("commun :");
    if (process.env.CAPTURE_PAGES) {
      await page.getByRole("searchbox", { name: "Rechercher un poste" }).fill("");
      await page.screenshot({ path: `${process.env.CAPTURE_PAGES}bibliotheque.png` });
      await page.getByRole("searchbox", { name: "Rechercher un poste" }).fill("menage a l heure");
    }
    const poste = await prisma.poste.findFirstOrThrow({ where: { libelle, agenceId: null } });
    expect((await prisma.prixAgence.findUniqueOrThrow({ where: { agenceId_posteId: { agenceId: agence.id, posteId: poste.id } } })).prixCentimes).toBe(3750);
    await ligne.getByRole("button", { name: /^Rétablir le prix commun/ }).click();
    await expect(ligne).not.toContainText("commun :");
    expect(await prisma.prixAgence.count({ where: { agenceId: agence.id } })).toBe(0);

    await page.getByRole("button", { name: "Ajouter un poste à ma bibliothèque" }).click();
    const form = page.getByRole("form", { name: "Nouveau poste" });
    await form.getByLabel("Libellé").fill("Portail coulissant");
    await form.getByLabel("Domaine").fill("Serrurerie");
    await form.getByLabel("Prix TTC (€)").fill("120");
    await form.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByRole("searchbox", { name: "Rechercher un poste" }).fill("portail coulissant");
    const nouveau = page.getByTestId("poste").filter({ hasText: "Portail coulissant" });
    await expect(nouveau).toContainText("poste de votre agence");
    await expect(nouveau).toContainText("120,00 €");
    page.once("dialog", (d) => void d.accept()); // confirmation de la suppression
    await nouveau.getByRole("button", { name: /^Supprimer le poste/ }).click();
    await expect(nouveau).toHaveCount(0);

    await expect(page.getByRole("link", { name: "Grille de vétusté commune" })).toHaveCount(0);
    expect((await page.goto("/administration/vetuste"))?.status()).toBe(404);

    // TVA : menu 0 / 10 / 20 %, prix HT affiché sous le prix TTC.
    await page.goto("/bibliotheque");
    await page.getByRole("searchbox", { name: "Rechercher un poste" }).fill("Ménage (à l'heure)");
    const menage = page.getByTestId("poste").filter({ hasText: "Ménage (à l'heure)" });
    await expect(menage.getByRole("combobox", { name: /^TVA/ })).toHaveValue("20");
    await expect(menage.getByTestId("prix-ht")).toContainText("55,00");
    await menage.getByRole("combobox", { name: /^TVA/ }).selectOption("10");
    await expect(menage).toContainText("commune : 20 %");
    await menage.getByRole("combobox", { name: /^TVA/ }).selectOption("20");
    await expect(menage).not.toContainText("commune : 20 %");

    // Grille de vétusté de l'agence : sa propre valeur, puis retour à la valeur commune.
    await page.goto("/vetuste");
    const cat = page.getByTestId("categorie").first();
    const avant = await cat.getByRole("button", { name: /^Modifier Usure par an/ }).textContent();
    await cat.getByRole("button", { name: /^Modifier Usure par an/ }).click();
    await cat.getByRole("textbox", { name: /^Usure par an/ }).fill("33");
    await page.keyboard.press("Enter");
    await expect(cat).toContainText("vos valeurs");
    await expect(cat).toContainText("33 %");
    await cat.getByRole("button", { name: "Rétablir" }).click();
    await expect(cat).not.toContainText("vos valeurs");
    await expect(cat.getByRole("button", { name: /^Modifier Usure par an/ })).toHaveText(avant!);
  });

  test("nouveau prix proposé : pastille dans le menu, accepter depuis la bibliothèque", async ({ page, agence }) => {
    const poste = await prisma.poste.findFirstOrThrow({ where: { code: "MENAGE_A_L_HEURE" } });
    await prisma.prixAgence.create({
      data: { agenceId: agence.id, posteId: poste.id, prixCentimes: poste.prixCentimes, surDevis: poste.surDevisParDefaut, propositionPrix: poste.prixCentimes + 500, propositionSurDevis: false, propositionLe: new Date() },
    });
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Bibliothèque de prix/ })).toContainText("1");
    await page.getByRole("link", { name: /Bibliothèque de prix/ }).click();
    await expect(page.getByTestId("propositions")).toContainText("1 nouveau prix proposé");
    await page.getByRole("button", { name: "Voir les propositions" }).click();
    await expect(page.getByTestId("poste")).toHaveCount(1);
    await page.getByRole("button", { name: /^Accepter le nouveau prix/ }).click();
    await expect(page.getByTestId("propositions")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Bibliothèque de prix/ })).not.toContainText("1");
    expect(await prisma.prixAgence.count({ where: { agenceId: agence.id } })).toBe(0);
  });

  test("administratrice : grille de vétusté modifiable (puis remise en état)", async ({ page, agence }) => {
    await prisma.agence.update({ where: { id: agence.id }, data: { administrateur: true } });
    const peinture = await prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "PEINTURE" } });
    try {
      await page.goto("/administration/vetuste");
      const ligne = page.getByTestId("categorie").filter({ hasText: peinture.libelle });
      await ligne.getByRole("button", { name: /^Modifier Usure par an/ }).click();
      await ligne.getByRole("textbox", { name: /^Usure par an/ }).fill("12,5");
      await page.keyboard.press("Enter");
      await expect(ligne).toContainText("12,5 %");
      await expect(ligne).toContainText("modifiée par une administratrice");
      if (process.env.CAPTURE_PAGES) await page.screenshot({ path: `${process.env.CAPTURE_PAGES}vetuste.png`, fullPage: true });
      expect((await prisma.categorieVetuste.findUniqueOrThrow({ where: { id: peinture.id } })).tauxAnnuel).toBe(12.5);
      await page.goto("/administration/bibliotheque");
      await expect(page.getByRole("heading", { level: 1, name: "Bibliothèque commune" })).toBeVisible();
      // Modifier un poste existant (libellé, unité) depuis la bibliothèque commune.
      const tonte = await prisma.poste.findUniqueOrThrow({ where: { code: "TONTE_DE_PELOUSE" } });
      try {
        await page.getByRole("searchbox", { name: "Rechercher un poste" }).fill("tonte");
        const ligneTonte = page.getByTestId("poste").filter({ hasText: tonte.libelle });
        await ligneTonte.getByRole("button", { name: /^Modifier le poste/ }).click();
        const form = page.getByRole("form", { name: /^Modifier le poste/ });
        await form.getByLabel("Libellé").fill("Tonte de pelouse (jusqu'à 100 m²)");
        await form.getByRole("button", { name: "Enregistrer" }).click();
        await expect(page.getByTestId("poste").filter({ hasText: "Tonte de pelouse (jusqu'à 100 m²)" })).toBeVisible();
        expect((await prisma.poste.findUniqueOrThrow({ where: { id: tonte.id } })).libelle).toBe("Tonte de pelouse (jusqu'à 100 m²)");
        await page.getByRole("searchbox", { name: "Rechercher un poste" }).fill("menage a l heure");
        await expect(page.getByTestId("poste").first().getByRole("button", { name: /^Supprimer le poste/ })).toHaveCount(0);
      } finally {
        await prisma.poste.update({ where: { id: tonte.id }, data: { libelle: tonte.libelle, modifie: false } });
      }
      await expect(page.getByRole("link", { name: "Grille de vétusté commune" })).toBeVisible();
    } finally {
      await prisma.categorieVetuste.update({ where: { id: peinture.id }, data: { tauxAnnuel: peinture.tauxAnnuel, modifie: false } });
      await prisma.vetusteAgence.deleteMany({ where: { categorieId: peinture.id } });
    }
  });
});
