import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

const ligne = (page: Page, element: string) => page.getByTestId("ligne").filter({ hasText: element });
const groupe = (page: Page, piece: string) => page.getByTestId(`groupe-${piece}`);
const recap = (page: Page, nom: string) => page.getByTestId(`recap-${nom}`);
const euros = (montant: string) => new RegExp(`${montant.replace(" ", "\\s")}\\s€`);

test.describe("Écran du dossier", () => {
  test("ouverture : statut En cours, pièces, sous-totaux, récapitulatif, à vérifier", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);

    await expect(page.getByRole("heading", { name: "12 rue des Lilas, 44000 Nantes" })).toBeVisible();
    await expect(page.getByTestId("statut")).toHaveText("En cours"); // « à traiter » passe « en cours » à l'ouverture
    await expect(page.getByRole("button", { name: /^Locataire/ })).toContainText("M. Durand");
    await expect(page.getByTestId("duree")).toHaveText(/3 ans/);
    await expect(page.getByText("2 photos écartées : trop petites")).toBeVisible();
    await expect(page.getByTestId("champ-dateEntree").getByText("à vérifier")).toBeVisible();
    await expect(page.getByTestId("champ-locataireNom").getByText("à vérifier")).toHaveCount(0);

    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(euros("27,00"));
    await expect(groupe(page, "Cuisine").getByTestId("sous-total")).toHaveText(euros("90,00"));
    await expect(ligne(page, "Murs")).not.toContainText("Bibliothèque"); // prix de la bibliothèque : pas de pastille
    await expect(ligne(page, "Plaque de cuisson")).toContainText("Estimé IA");
    await expect(ligne(page, "Plaque de cuisson").getByTestId("a-verifier")).toBeVisible();
    await expect(ligne(page, "Murs").getByTestId("a-verifier")).toHaveCount(0);

    await expect(recap(page, "depot")).toHaveText(euros("800,00"));
    await expect(recap(page, "brut")).toHaveText(euros("140,00"));
    await expect(recap(page, "vetuste")).toHaveText(euros("23,00"));
    await expect(recap(page, "net-imputations")).toHaveText(euros("117,00"));
    await expect(recap(page, "autres")).toHaveText(euros("50,00"));
    await expect(recap(page, "net-retenu")).toHaveText(euros("167,00"));
    await expect(page.getByTestId("recap-resultat")).toContainText("Somme à restituer");
    await expect(page.getByTestId("recap-resultat")).toContainText(euros("633,00"));

    await page.reload();
    await expect(page.getByTestId("statut")).toHaveText("En cours");
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Dossiers en cours/ })).toContainText("1");
  });

  test("un prix modifié met à jour le sous-total de la pièce et le récapitulatif, et persiste", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    const murs = ligne(page, "Murs");

    await murs.getByRole("button", { name: /^Prix unitaire TTC/ }).click();
    const champ = murs.getByRole("textbox", { name: "Prix unitaire TTC" });
    await champ.fill("20,00");
    await champ.press("Enter");

    await expect(murs.getByRole("button", { name: /^Prix unitaire TTC/ })).toContainText(euros("20,00"));
    await expect(murs).toContainText("Modifié");
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(euros("39,00"));
    await expect(recap(page, "net-imputations")).toHaveText(euros("129,00"));
    await expect(recap(page, "net-retenu")).toHaveText(euros("179,00"));
    await expect(page.getByTestId("recap-resultat")).toContainText(euros("621,00"));

    await page.reload(); // le serveur reste la source de vérité
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(euros("39,00"));
    await expect(ligne(page, "Murs")).toContainText("Modifié");
  });

  test("clavier : Entrée ouvre, Échap annule, Tab valide et passe à la cellule suivante", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    const murs = ligne(page, "Murs");
    const qte = murs.getByRole("button", { name: /^Quantité/ });

    await qte.focus();
    await page.keyboard.press("Enter");
    const champ = murs.getByRole("textbox", { name: "Quantité" });
    await expect(champ).toBeFocused();
    await champ.fill("9");
    await page.keyboard.press("Escape");
    await expect(qte).toContainText("2");
    await expect(qte).toBeFocused();

    await qte.focus();
    await page.keyboard.press("F2");
    await murs.getByRole("textbox", { name: "Quantité" }).fill("3");
    await page.keyboard.press("Tab");
    await expect(qte).toContainText("3");
    await expect(murs.getByRole("button", { name: /^Unité/ })).toBeFocused();
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(euros("33,00")); // 3 × 10 € × 60 % + 15 €
  });

  test("saisie invalide : bordure rouge et message, valeur inchangée, rien n'est envoyé", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const envois: string[] = [];
    page.on("request", (r) => r.method() !== "GET" && r.url().includes("/api/") && envois.push(r.url()));
    await page.goto(`/dossiers/${d.id}`);
    const murs = ligne(page, "Murs");

    await murs.getByRole("button", { name: /^Prix unitaire TTC/ }).click();
    const champ = murs.getByRole("textbox", { name: "Prix unitaire TTC" });
    await champ.fill("abc");
    await champ.press("Enter");
    await expect(murs.getByRole("alert")).toHaveText(/Montant invalide/);
    await expect(champ).toHaveAttribute("aria-invalid", "true");
    await expect(champ).toHaveClass(/border-destructive/);
    expect(envois).toEqual([]);

    await champ.press("Escape");
    await expect(murs.getByRole("button", { name: /^Prix unitaire TTC/ })).toContainText(euros("10,00"));
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(euros("27,00"));

    // Pourcentage hors bornes
    for (const colonne of ["Part locataire", "Vétusté"]) {
      await murs.getByRole("button", { name: new RegExp(`^${colonne}`) }).click();
      await murs.getByRole("textbox", { name: colonne }).fill("150");
      await page.keyboard.press("Enter");
      await expect(murs.getByRole("alert")).toBeVisible();
      await expect(murs.getByRole("textbox", { name: colonne })).toHaveClass(/border-destructive/);
      await page.keyboard.press("Escape");
    }
    await murs.getByRole("button", { name: /^Vétusté/ }).click();
    await murs.getByRole("textbox", { name: "Vétusté" }).fill("12,345"); // plus de 2 décimales
    await page.keyboard.press("Enter");
    await expect(murs.getByRole("alert")).toBeVisible();
    await page.keyboard.press("Escape");
    expect(envois).toEqual([]);
  });

  test("passer une ligne sur devis, saisir le montant, revenir au prix", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    const robinet = ligne(page, "Robinet");

    await robinet.getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Passer sur devis" }).click();
    await expect(robinet).toContainText("Sur devis");
    await expect(robinet).not.toContainText("montant manquant");
    await expect(robinet).toContainText("sur devis");
    await expect(page.getByTestId("recap-incompletes")).toHaveCount(0);
    await expect(page.getByTestId("recap-sur-devis")).toContainText("1 ligne sur devis");
    await expect(recap(page, "net-imputations")).toHaveText(euros("77,00"));

    await robinet.getByRole("button", { name: /^Montant du devis TTC/ }).click();
    await robinet.getByRole("textbox", { name: "Montant du devis TTC" }).fill("450");
    await page.keyboard.press("Enter");
    await expect(robinet).not.toContainText("montant manquant");
    await expect(robinet).toContainText(euros("450,00"));
    await expect(page.getByTestId("recap-sur-devis")).toHaveCount(0);
    await expect(recap(page, "net-imputations")).toHaveText(euros("527,00"));

    await robinet.getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Joindre le devis" }).click();
    await page.getByLabel("Fichier du devis").setInputFiles({ name: "devis-plomberie.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% devis\n") });
    const lien = robinet.getByRole("link", { name: /devis-plomberie\.pdf/ });
    await expect(lien).toBeVisible();
    await expect(lien).toHaveAttribute("href", /\/api\/fichiers\//);

    await page.reload();
    await expect(ligne(page, "Robinet").getByRole("link", { name: /devis-plomberie\.pdf/ })).toBeVisible();
    await ligne(page, "Robinet").getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Revenir au prix" }).click();
    await expect(ligne(page, "Robinet")).toContainText(euros("40,00"));
    await expect(recap(page, "net-imputations")).toHaveText(euros("117,00"));
  });

  test("marquer une ligne comme non vérifiée puis vérifiée (enregistré)", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    const robinet = ligne(page, "Robinet");
    await expect(robinet.getByTestId("a-verifier")).toHaveCount(0);
    await robinet.getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Marquer comme non vérifié" }).click();
    await expect(robinet.getByTestId("a-verifier")).toBeVisible();
    await expect(page.getByText("Enregistré")).toBeVisible();

    await page.reload();
    await expect(ligne(page, "Robinet").getByTestId("a-verifier")).toBeVisible();
    await ligne(page, "Robinet").getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Marquer comme vérifié" }).click();
    await expect(ligne(page, "Robinet").getByTestId("a-verifier")).toHaveCount(0);
  });

  test("photos : agrandissement avec la photo d'entrée, import, choix parmi les EDL", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);

    // Murs : une photo d'entrée et une de sortie, côte à côte dans la visionneuse.
    await ligne(page, "Murs").getByRole("button", { name: /^Agrandir la photo/ }).first().click();
    const visionneuse = page.getByRole("dialog", { name: /Photos/ });
    await expect(visionneuse.getByRole("img")).toHaveCount(2);
    await expect(visionneuse.getByText("À l'entrée")).toBeVisible();
    await expect(visionneuse.getByText("À la sortie")).toBeVisible();
    await page.keyboard.press("Escape");

    // Import sur le parquet (aucune photo).
    const parquet = ligne(page, "Parquet");
    await expect(parquet.getByRole("img")).toHaveCount(0);
    await parquet.getByRole("button", { name: "Changer / ajouter une photo" }).click();
    const dialogue = page.getByRole("dialog", { name: "Changer / ajouter une photo" });
    await dialogue.getByRole("tab", { name: "Importer" }).click();
    const image = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#d66" } }).png().toBuffer();
    await dialogue.getByLabel("Choisir une photo").setInputFiles({ name: "parquet.png", mimeType: "image/png", buffer: image });
    await expect(parquet.getByRole("img")).toHaveCount(1);
    await expect(dialogue).toBeHidden();

    // Refus d'un fichier qui n'est pas une image.
    await parquet.getByRole("button", { name: "Changer / ajouter une photo" }).click();
    await page.getByRole("tab", { name: "Importer" }).click();
    await page.getByLabel("Choisir une photo").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("pas une image") });
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText(/JPEG ou PNG/);

    // Choix parmi les photos du dossier (3 extraites + 1 importée).
    await page.getByRole("tab", { name: "Choisir dans les EDL" }).click();
    const choix = page.getByRole("dialog").getByRole("checkbox");
    await expect(choix).toHaveCount(4);
    await choix.first().check();
    await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
    await expect(parquet.getByRole("img")).toHaveCount(2);

    await page.reload();
    await expect(ligne(page, "Parquet").getByRole("img")).toHaveCount(2);
  });

  test("autre retenue : « Loyer impayé 300 € » augmente le net retenu", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    await expect(recap(page, "net-retenu")).toHaveText(euros("167,00"));

    const zone = page.getByTestId("autres-retenues");
    await zone.getByLabel("Libellé").fill("Loyer impayé");
    await zone.getByLabel("Montant").fill("abc");
    await zone.getByRole("button", { name: "Ajouter" }).click();
    await expect(zone.getByRole("alert")).toContainText(/Montant invalide/);
    await zone.getByLabel("Montant").fill("300");
    await zone.getByRole("button", { name: "Ajouter" }).click();

    await expect(zone.getByText("Loyer impayé")).toBeVisible();
    await expect(recap(page, "autres")).toHaveText(euros("350,00"));
    await expect(recap(page, "net-retenu")).toHaveText(euros("467,00"));
    await page.reload();
    await expect(recap(page, "net-retenu")).toHaveText(euros("467,00"));

    await zone.getByRole("button", { name: /Supprimer .*Loyer impayé/ }).click();
    await expect(zone.getByText("Loyer impayé")).toHaveCount(0);
    await expect(recap(page, "net-retenu")).toHaveText(euros("167,00"));
  });

  test("total dû par le locataire quand le net dépasse le dépôt", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    const zone = page.getByTestId("autres-retenues");
    await zone.getByLabel("Libellé").fill("Loyers impayés");
    await zone.getByLabel("Montant").fill("1 000,00 €");
    await zone.getByRole("button", { name: "Ajouter" }).click();
    await expect(page.getByTestId("recap-resultat")).toContainText("Total dû par le locataire");
    await expect(page.getByTestId("recap-resultat")).toContainText(euros("367,00"));
  });

  test("valider le dossier : statut Validé, édition toujours possible, repasser en cours", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    await page.getByRole("button", { name: "Valider le dossier" }).click();
    await expect(page.getByTestId("statut")).toHaveText("Validé");
    await expect(page.getByRole("button", { name: "Repasser en cours" })).toBeVisible();

    await ligne(page, "Murs").getByRole("button", { name: /^Quantité/ }).click();
    await ligne(page, "Murs").getByRole("textbox", { name: "Quantité" }).fill("4");
    await page.keyboard.press("Enter");
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Quantité/ })).toContainText("4");
    await expect(page.getByTestId("statut")).toHaveText("Validé");

    await page.reload();
    await expect(page.getByTestId("statut")).toHaveText("Validé");
    await page.getByRole("button", { name: "Repasser en cours" }).click();
    await expect(page.getByTestId("statut")).toHaveText("En cours");
  });

  test("en-tête : changer la date d'entrée recalcule la vétusté (sauf lignes modifiées à la main)", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await prisma.ligne.update({ where: { id: d.lignes.Parquet }, data: { pctModifie: true } });
    await page.goto(`/dossiers/${d.id}`);
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Part locataire/ })).toContainText("60 %");
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Vétusté/ })).toContainText("40 %");

    await page.getByRole("button", { name: /^Date d'entrée/ }).click();
    await page.getByLabel("Date d'entrée", { exact: true }).fill("2018-01-01");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("duree")).toHaveText(/5 ans/);
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Part locataire/ })).toContainText("40 %");
    await expect(ligne(page, "Parquet").getByRole("button", { name: /^Part locataire/ })).toContainText("50 %");
    await expect(page.getByTestId("champ-dateEntree").getByText("à vérifier")).toHaveCount(0);

    // Dates inversées : alerte, vétusté conservée.
    await page.getByRole("button", { name: /^Date de sortie/ }).click();
    await page.getByLabel("Date de sortie", { exact: true }).fill("2017-01-01");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "antérieure" })).toBeVisible();
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Part locataire/ })).toContainText("40 %");

    await page.reload();
    await expect(page.getByRole("alert").filter({ hasText: "antérieure" })).toBeVisible();
  });

  test("part locataire modifiable ; ligne sur devis : montant TTC du devis en PU, net dans le total", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await prisma.ligne.update({ where: { id: d.lignes.Robinet }, data: { surDevis: true, origine: "SUR_DEVIS", montantDevisCentimes: 45000, pctLocataire: 60 } });
    await page.goto(`/dossiers/${d.id}`);
    const robinet = ligne(page, "Robinet");
    await expect(robinet.getByRole("button", { name: /^Montant du devis TTC/ })).toContainText(euros("450,00"));
    await expect(robinet.getByRole("button", { name: /^Part locataire/ })).toContainText("60 %");
    await expect(robinet).toContainText(euros("270,00")); // net dans la colonne Total
    await robinet.getByRole("button", { name: /^Montant du devis TTC/ }).click();
    await expect(robinet.getByRole("textbox", { name: "Montant du devis TTC" })).toHaveValue("450,00");
    await page.keyboard.press("Escape");

    const murs = ligne(page, "Murs");
    await murs.getByRole("button", { name: /^Part locataire/ }).click();
    await murs.getByRole("textbox", { name: "Part locataire" }).fill("50");
    await page.keyboard.press("Enter");
    await expect(murs.getByRole("button", { name: /^Vétusté/ })).toContainText("50 %");
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(euros("25,00")); // 10 € + 15 €
  });

  test("1440 px : le tableau tient sans défilement horizontal, en-tête Part locataire % sur 2 lignes au plus, boutons du récapitulatif dans la carte", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/dossiers/${d.id}`);
    const tableau = page.locator("table").first();
    await expect(tableau.getByTestId("sous-total").first()).toBeVisible();
    const mesures = await tableau.evaluate((t) => ({ sw: t.scrollWidth, cw: t.parentElement!.clientWidth }));
    expect(mesures.sw).toBeLessThanOrEqual(mesures.cw);
    const th = tableau.getByRole("columnheader", { name: "Part locataire %" });
    const lignes = await th.evaluate((e) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; // lignes de texte réellement affichées
    });
    expect(lignes).toBeLessThanOrEqual(2);
    const vet = (await tableau.getByRole("columnheader", { name: "Vétusté %" }).boundingBox())!;
    const part = (await th.boundingBox())!;
    expect(Math.abs(vet.y - part.y)).toBeLessThan(1);
    const carte = (await page.getByRole("complementary").boundingBox())!;
    for (const cible of [page.getByRole("link", { name: /Imprimer/ }), page.getByRole("button", { name: /Télécharger le PDF/ })]) {
      const b = (await cible.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(carte.x + carte.width);
    }
  });

  test("Vétusté % et Part locataire % : modifier l'une met l'autre à jour, persiste après rechargement", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const corps: Record<string, unknown>[] = [];
    page.on("request", (r) => r.method() === "PATCH" && corps.push(r.postDataJSON()));
    await page.goto(`/dossiers/${d.id}`);
    const murs = ligne(page, "Murs");
    const vetuste = murs.getByRole("button", { name: /^Vétusté/ });
    const part = murs.getByRole("button", { name: /^Part locataire/ });
    await expect(vetuste).toContainText("40 %");
    await expect(part).toContainText("60 %");
    await expect(vetuste).not.toContainText("abattement");

    await vetuste.click();
    await expect(murs.getByRole("textbox", { name: "Vétusté" })).toHaveValue("40");
    await murs.getByRole("textbox", { name: "Vétusté" }).fill("30");
    await page.keyboard.press("Enter");
    await expect(vetuste).toContainText("30 %");
    await expect(part).toContainText("70 %");
    expect(corps.at(-1)).toEqual({ pct: 70 });
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toBeVisible();

    await page.reload();
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Vétusté/ })).toContainText("30 %");
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Part locataire/ })).toContainText("70 %");

    // Part locataire (clavier : F2, décimales à la française) met la vétusté à jour.
    await ligne(page, "Murs").getByRole("button", { name: /^Part locataire/ }).focus();
    await page.keyboard.press("F2");
    await ligne(page, "Murs").getByRole("textbox", { name: "Part locataire" }).fill("57,14");
    await page.keyboard.press("Enter");
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Vétusté/ })).toContainText("42,86 %");
    expect(corps.at(-1)).toEqual({ pct: 57.14 });
    await page.reload();
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Vétusté/ })).toContainText("42,86 %");
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Part locataire/ })).toContainText("57,14 %");
  });

  test("date saisie à moitié : message, rien n'est envoyé, la date n'est pas effacée", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const envois: string[] = [];
    page.on("request", (r) => r.method() === "PATCH" && envois.push(r.url()));
    await page.goto(`/dossiers/${d.id}`);
    await page.getByRole("button", { name: /^Date de sortie/ }).click();
    const champ = page.getByLabel("Date de sortie", { exact: true });
    await champ.press("Delete"); // le jour est effacé, mois et année restent : date incomplète (valeur lue « vide »)
    await champ.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: /incomplète/ })).toBeVisible();
    expect(envois).toEqual([]);
    await champ.press("Escape");
    await expect(page.getByRole("button", { name: /^Date de sortie/ })).toContainText("01/01/2023");
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: d.id } })).dateSortie).not.toBeNull();
  });

  test("nom du dossier : titre de l'écran, de l'onglet et nom du PDF téléchargé", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    await page.getByRole("button", { name: /^Nom du dossier/ }).click();
    await page.getByRole("textbox", { name: /^Nom du dossier/ }).fill("Dupont — sortie décembre");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dupont — sortie décembre");
    await page.reload();
    await expect(page).toHaveTitle(/Dupont — sortie décembre/);
    const [t] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger le PDF" }).click()]);
    expect(t.suggestedFilename()).toMatch(/^Chiffrage-Dupont-sortie-decembre-\d{4}-\d{2}-\d{2}\.pdf$/);
  });

  test("ajouter une ligne et une pièce, supprimer une ligne, replier une pièce", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);

    // Ligne à partir d'un poste de la bibliothèque : travaux repris du poste.
    await groupe(page, "Salon").getByRole("button", { name: "+ Ajouter une ligne" }).click();
    const libelle = await page.locator("#postes-bibliotheque option").first().getAttribute("value");
    expect(libelle).toBeTruthy();
    await page.getByRole("textbox", { name: "Élément (facultatif)" }).fill("Plinthes");
    await page.getByLabel("Poste de la bibliothèque").fill(libelle!);
    await page.getByRole("button", { name: "Ajouter la ligne" }).click();
    await expect(page.getByTestId("ligne")).toHaveCount(5);
    await expect(ligne(page, "Plinthes")).toContainText(libelle!);
    // Pièce choisie dans le menu déroulant.
    await page.getByRole("button", { name: "+ Ajouter une pièce" }).click();
    await page.getByLabel("Pièce", { exact: true }).selectOption("Chambre 1");
    await page.getByRole("button", { name: "Créer la pièce" }).click();
    await expect(groupe(page, "Chambre 1")).toBeVisible();
    await expect(page.getByTestId("ligne")).toHaveCount(6);
    await page.reload();
    await expect(page.getByTestId("ligne")).toHaveCount(6);

    // Déplacer : descendre d'un rang, puis vers une autre pièce.
    const salon = page.getByTestId("ligne"); // le Salon est la première pièce
    await expect(salon.first()).toContainText("Murs");
    await ligne(page, "Murs").getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Descendre" }).click();
    await expect(salon.first()).toContainText("Parquet");
    await ligne(page, "Plinthes").getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Déplacer vers une autre pièce…" }).click();
    await page.getByLabel("Vers la pièce").selectOption("Chambre 1");
    await page.getByRole("button", { name: "Déplacer", exact: true }).click();
    await expect(ligne(page, "Plinthes")).toHaveCount(1);
    expect(await prisma.ligne.findFirstOrThrow({ where: { dossierId: d.id, element: "Plinthes" } })).toMatchObject({ piece: "Chambre 1" });

    // Glisser-déposer : le Parquet (1re ligne du Salon) glisse sur la 2e ligne et passe après elle.
    await page.getByLabel("Glisser pour déplacer : Parquet").dragTo(salon.nth(1));
    await expect(salon.nth(1)).toContainText("Parquet");

    await ligne(page, "Robinet").getByRole("button", { name: "Actions de la ligne" }).click();
    await page.getByRole("menuitem", { name: "Supprimer" }).click();
    await expect(ligne(page, "Robinet")).toHaveCount(0);
    await expect(groupe(page, "Cuisine").getByTestId("sous-total")).toHaveText(euros("50,00"));

    const sousTotal = await groupe(page, "Salon").getByTestId("sous-total").textContent();
    await groupe(page, "Salon").getByRole("button", { name: /^Replier/ }).click();
    await expect(ligne(page, "Murs")).toHaveCount(0);
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(sousTotal!);
    await groupe(page, "Salon").getByRole("button", { name: /^Déplier/ }).click();
    await expect(ligne(page, "Murs")).toBeVisible();
  });

  test("erreur serveur : message, valeur rétablie", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    await page.route("**/api/lignes/*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { erreur: "Panne" } }) : r.continue()));
    const murs = ligne(page, "Murs");
    await murs.getByRole("button", { name: /^Prix unitaire TTC/ }).click();
    await murs.getByRole("textbox", { name: "Prix unitaire TTC" }).fill("99");
    await page.keyboard.press("Enter");
    await expect(page.getByText("L'enregistrement a échoué")).toBeVisible();
    await expect(murs.getByRole("button", { name: /^Prix unitaire TTC/ })).toContainText(euros("10,00"));
    await expect(groupe(page, "Salon").getByTestId("sous-total")).toHaveText(euros("27,00"));
  });

  test("erreur serveur sur Vétusté % : les deux cellules reviennent aux valeurs d'origine et l'erreur s'affiche", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    await page.route("**/api/lignes/*", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { erreur: "Panne" } }) : r.continue()));
    const murs = ligne(page, "Murs");
    await murs.getByRole("button", { name: /^Vétusté/ }).click();
    await murs.getByRole("textbox", { name: "Vétusté" }).fill("30");
    await page.keyboard.press("Enter");
    await expect(page.getByText("L'enregistrement a échoué")).toBeVisible();
    await expect(murs.getByRole("button", { name: /^Vétusté/ })).toContainText("40 %");
    await expect(murs.getByRole("button", { name: /^Part locataire/ })).toContainText("60 %");
    await page.reload();
    await expect(ligne(page, "Murs").getByRole("button", { name: /^Vétusté/ })).toContainText("40 %");
  });

  test("saisie équivalente (« 40,0 » sur 40, « 60 % » sur 60) : rien n'est envoyé", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const envois: string[] = [];
    page.on("request", (r) => r.method() === "PATCH" && envois.push(r.url()));
    await page.goto(`/dossiers/${d.id}`);
    const murs = ligne(page, "Murs");
    await murs.getByRole("button", { name: /^Vétusté/ }).click();
    await murs.getByRole("textbox", { name: "Vétusté" }).fill("40,0");
    await page.keyboard.press("Enter");
    await murs.getByRole("button", { name: /^Part locataire/ }).click();
    await murs.getByRole("textbox", { name: "Part locataire" }).fill("60 %");
    await page.keyboard.press("Enter");
    await expect(murs.getByRole("button", { name: /^Part locataire/ })).toContainText("60 %");
    expect(envois).toEqual([]);
  });

  test("suppression du dossier : à la corbeille, retour à l'accueil, compteurs à jour, restauration puis effacement définitif", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await agence.semer({ adresseLogement: "Autre bien", locataireNom: "Mme Autre", statut: "VALIDE" });
    await page.goto(`/dossiers/${d.id}`);
    await page.getByRole("button", { name: "Supprimer le dossier" }).click();
    const dialogue = page.getByRole("dialog", { name: "Supprimer ce dossier ?" });
    await dialogue.getByRole("button", { name: "Mettre à la corbeille" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: /Dossiers en cours/ })).toContainText("0");
    await expect(page.getByRole("link", { name: /Dossiers validés/ })).toContainText("1");
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: d.id } })).supprimeLe).not.toBeNull();
    expect((await page.goto(`/dossiers/${d.id}`))?.status()).toBe(404); // dans la corbeille : plus consultable

    // Corbeille : restaurer, puis supprimer de nouveau et effacer définitivement.
    await page.goto("/corbeille");
    const ligneCorbeille = page.getByRole("row", { name: /Lilas/ });
    await ligneCorbeille.getByRole("button", { name: "Restaurer" }).click();
    await expect(page.getByText("La corbeille est vide")).toBeVisible();
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: d.id } })).supprimeLe).toBeNull();

    await page.goto("/");
    await page.getByRole("row", { name: /Lilas/ }).getByRole("button", { name: "Supprimer" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Mettre à la corbeille" }).click();
    await expect(page.getByRole("row", { name: /Lilas/ })).toHaveCount(0);
    await page.goto("/corbeille");
    await page.getByRole("row", { name: /Lilas/ }).getByRole("button", { name: "Effacer définitivement" }).click();
    const definitif = page.getByRole("dialog", { name: "Effacer définitivement ce dossier ?" });
    const confirmer = definitif.getByRole("button", { name: "Effacer définitivement" });
    await expect(confirmer).toBeDisabled();
    await definitif.getByLabel(/Saisissez SUPPRIMER/).fill("SUPPRIMER");
    await confirmer.click();
    await expect(page.getByText("La corbeille est vide")).toBeVisible();
    expect(await prisma.dossier.count({ where: { id: d.id } })).toBe(0);
  });

  test("archiver un dossier : il quitte la liste et les compteurs, reste consultable, puis désarchivage", async ({ page, agence }) => {
    const d = await agence.semer({ adresseLogement: "5 rue des Archives", locataireNom: "M. Rangé", statut: "VALIDE" });
    await page.goto("/");
    await page.getByRole("row", { name: /Archives/ }).getByRole("button", { name: "Archiver" }).click();
    await expect(page.getByRole("row", { name: /rue des Archives/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Dossiers validés/ })).toContainText("0");
    await page.goto("/archives");
    await expect(page.getByRole("row", { name: /rue des Archives/ })).toBeVisible();
    await page.getByRole("row", { name: /rue des Archives/ }).getByRole("button", { name: "Désarchiver" }).click();
    await expect(page.getByText("Aucun dossier archivé")).toBeVisible();
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: d.id } })).archiveLe).toBeNull();
  });

  test("analyse non terminée : écran de progression à la place du tableau", async ({ page, agence }) => {
    const enCours = await agence.semer({ adresseLogement: "1 rue A", locataireNom: "A", analyse: "EN_COURS", analyseDebutLe: new Date() });
    await page.goto(`/dossiers/${enCours.id}`);
    await expect(page.getByRole("heading", { name: "Analyse en cours…" })).toBeVisible();
    await expect(page.getByTestId("ligne")).toHaveCount(0);

    const attente = await agence.semer({ adresseLogement: "2 rue B", locataireNom: "B", analyse: "EN_ATTENTE" });
    await page.goto(`/dossiers/${attente.id}`);
    await expect(page.getByText("En attente…")).toBeVisible();

    const echec = await agence.semer({ adresseLogement: "3 rue C", locataireNom: "C", analyse: "ECHEC" });
    await page.goto(`/dossiers/${echec.id}`);
    await expect(page.getByRole("button", { name: "Relancer" })).toBeVisible();
  });

  test("analyse en échec : suppression du dossier, retour à l'accueil, compteur décrémenté", async ({ page, agence }) => {
    await agence.semer({ adresseLogement: "Bien normal", locataireNom: "N", statut: "A_TRAITER" });
    const echec = await agence.semer({ adresseLogement: "Mauvais fichier", locataireNom: "C", statut: "A_TRAITER", analyse: "ECHEC" });
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Dossiers créés/ })).toContainText("2");
    await page.goto(`/dossiers/${echec.id}`);
    await expect(page.getByRole("heading", { name: "L'analyse n'a pas abouti" })).toBeVisible();
    await page.getByRole("button", { name: "Supprimer le dossier" }).click();
    const dialogue = page.getByRole("dialog", { name: "Supprimer ce dossier ?" });
    await dialogue.getByRole("button", { name: "Mettre à la corbeille" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: /Dossiers créés/ })).toContainText("1");
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: echec.id } })).supprimeLe).not.toBeNull();
  });

  test("analyse en cours : suppression possible (discrète) ; le dossier supprimé n'existe plus pour l'écran de suivi", async ({ page, agence }) => {
    const d = await agence.semer({ adresseLogement: "En cours", locataireNom: "E", analyse: "EN_COURS", analyseDebutLe: new Date() });
    await page.goto(`/dossiers/${d.id}`);
    await page.getByRole("button", { name: "Supprimer le dossier" }).click();
    const dialogue = page.getByRole("dialog", { name: "Supprimer ce dossier ?" });
    await dialogue.getByRole("button", { name: "Mettre à la corbeille" }).click();
    await expect(page).toHaveURL(/\/$/);
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: d.id } })).supprimeLe).not.toBeNull();
  });

  test("suivi : dossier supprimé ailleurs -> « Ce dossier n'existe plus. » avec lien vers l'accueil", async ({ page, agence }) => {
    const d = await agence.semer({ adresseLogement: "Fantôme", locataireNom: "F", analyse: "EN_COURS", analyseDebutLe: new Date() });
    await page.goto(`/dossiers/${d.id}`);
    await expect(page.getByRole("heading", { name: "Analyse en cours…" })).toBeVisible();
    await prisma.dossier.delete({ where: { id: d.id } });
    await expect(page.getByRole("heading", { name: "Ce dossier n'existe plus." })).toBeVisible({ timeout: 15_000 });
    await page.getByRole("link", { name: "Retour aux dossiers" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("suivi : erreur serveur -> « Connexion au serveur perdue, nouvel essai… », puis reprise", async ({ page, agence }) => {
    const d = await agence.semer({ adresseLogement: "Réseau", locataireNom: "R", analyse: "EN_COURS", analyseDebutLe: new Date() });
    let panne = true;
    await page.route("**/api/dossiers/*/etat", (route) => (panne ? route.fulfill({ status: 500, json: { erreur: "x" } }) : route.continue()));
    await page.goto(`/dossiers/${d.id}`);
    await expect(page.getByText("Connexion au serveur perdue, nouvel essai…")).toBeVisible();
    panne = false;
    await expect(page.getByText("Connexion au serveur perdue, nouvel essai…")).toBeHidden({ timeout: 15_000 });
  });

  test("suivi : session perdue -> redirection vers la connexion avec explication", async ({ page, agence }) => {
    const d = await agence.semer({ adresseLogement: "Session", locataireNom: "S", analyse: "EN_COURS", analyseDebutLe: new Date() });
    await page.goto(`/dossiers/${d.id}`);
    await prisma.session.deleteMany({ where: { agenceId: agence.id } });
    await expect(page).toHaveURL(/\/connexion\?raison=session/, { timeout: 15_000 });
    await expect(page.getByTestId("session-perdue")).toHaveText("Votre session a été fermée, probablement par une connexion depuis un autre poste. Reconnectez-vous.");
  });

  test("session perdue pendant l'édition : la modification redirige vers la connexion avec explication", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    await prisma.session.deleteMany({ where: { agenceId: agence.id } }); // connexion depuis un autre poste
    const murs = ligne(page, "Murs");
    await murs.getByRole("button", { name: /^Prix unitaire TTC/ }).click();
    const champ = murs.getByRole("textbox", { name: "Prix unitaire TTC" });
    await champ.fill("20,00");
    await champ.press("Enter");
    await expect(page).toHaveURL(/\/connexion\?raison=session/);
    await expect(page.getByTestId("session-perdue")).toContainText("Votre session a été fermée");
  });

  test("isolation : le dossier d'une autre agence répond 404", async ({ page, agence }) => {
    const autre = await prisma.agence.create({ data: { nom: "Autre", email: `autre-${Date.now()}@example.test`, motDePasseHash: "x" } });
    const dossier = await prisma.dossier.create({ data: { agenceId: autre.id, analyse: "TERMINEE" } });
    expect(agence.id).not.toBe(autre.id);
    const rep = await page.goto(`/dossiers/${dossier.id}`);
    expect(rep?.status()).toBe(404);
    await prisma.agence.delete({ where: { id: autre.id } });
  });

  test("ménage : retirer un élément recalcule les heures et le montant, puis le remettre", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const sans = await prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "SANS" } });
    await prisma.ligne.create({
      data: {
        dossierId: d.id, piece: "Ménage", ordrePiece: 9, ordre: 0, element: "Ménage de l'ensemble du logement",
        etatEntree: "NC", etatSortie: "NC", domaine: "Nettoyage", categorieId: sans.id, unite: "h", origine: "BIBLIOTHEQUE",
        prixUnitaireCentimes: 6000, pctLocataire: 100, quantite: 40 / 60,
        travaux: "Ménage : 40 min au total. Chambre (25 min) : nettoyage de la pièce, temps maximum de la pièce — sols (20 min) ; placard (20 min) ; Séjour (15 min) : fenêtre : adhésifs (15 min)",
        detailMenage: { pieces: [
          { piece: "Chambre", plafondMinutes: 25, elements: [{ texte: "sols (20 min)", minutes: 20, retire: false }, { texte: "placard (20 min)", minutes: 20, retire: false }] },
          { piece: "Séjour", plafondMinutes: 35, elements: [{ texte: "fenêtre : adhésifs (15 min)", minutes: 15, retire: false }] },
        ] },
      },
    });
    await page.goto(`/dossiers/${d.id}`);
    const menage = ligne(page, "Ménage de l'ensemble du logement");
    await expect(menage.getByTestId("detail-menage")).toContainText("Ménage : 40 min au total");
    await expect(menage).toContainText(euros("40,00"));

    await menage.getByRole("button", { name: "Retirer « fenêtre : adhésifs (15 min) » du ménage" }).click();
    await expect(menage.getByTestId("detail-menage")).toContainText("Ménage : 25 min au total");
    await expect(menage).toContainText(euros("25,00"));
    await page.reload();
    await expect(menage.getByTestId("detail-menage")).toContainText("Ménage : 25 min au total");
    // L'élément retiré n'est plus affiché (ni sa pièce, vide) ; on peut le faire réapparaître pour le remettre.
    await expect(menage.getByTestId("detail-menage")).not.toContainText("adhésifs");
    await expect(menage.getByTestId("detail-menage")).not.toContainText("Séjour");
    await menage.getByRole("button", { name: "Voir les éléments retirés (1)" }).click();
    await menage.getByRole("button", { name: "Remettre « fenêtre : adhésifs (15 min) » dans le ménage" }).click();
    await expect(menage.getByTestId("detail-menage")).toContainText("Ménage : 40 min au total");
    await expect(menage).toContainText(euros("40,00"));
    const enBase = await prisma.ligne.findFirstOrThrow({ where: { dossierId: d.id, piece: "Ménage" } });
    expect(enBase.travaux).toContain("fenêtre : adhésifs (15 min)");
  });

  test("ménage et détartrage : ajouter un élément dans le cadre, sans nouvelle ligne", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const sans = await prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "SANS" } });
    const p1 = await prisma.poste.findUniqueOrThrow({ where: { code: "DETARTRAGE_FORFAIT_1_A_2_ELEMENTS" } });
    const p3 = await prisma.poste.findUniqueOrThrow({ where: { code: "DETARTRAGE_FORFAIT_3_A_7_ELEMENTS" } });
    const commun = { dossierId: d.id, ordre: 0, etatEntree: "NC" as const, etatSortie: "NC" as const, domaine: "Nettoyage", categorieId: sans.id, origine: "BIBLIOTHEQUE" as const, pctLocataire: 100 };
    await prisma.ligne.create({
      data: {
        ...commun, piece: "Ménage", ordrePiece: 9, element: "Ménage de l'ensemble du logement", unite: "h", prixUnitaireCentimes: 6000, quantite: 20 / 60,
        travaux: "Ménage : 20 min au total. Séjour (20 min) : sols (20 min)",
        detailMenage: { pieces: [{ piece: "Séjour", plafondMinutes: 35, elements: [{ texte: "sols (20 min)", minutes: 20, retire: false }] }] },
      },
    });
    await prisma.ligne.create({
      data: {
        ...commun, piece: "Détartrage", ordrePiece: 10, element: "Détartrage de l'ensemble du logement", unite: p1.unite, posteId: p1.id,
        prixUnitaireCentimes: p1.prixCentimes, quantite: 1, travaux: "Détartrage : 2 éléments entartrés. Cuisine : évier ; WC : cuvette",
        detailDetartrage: { elements: [{ piece: "Cuisine", texte: "évier", nombre: 1, retire: false }, { piece: "WC", texte: "cuvette", nombre: 1, retire: false }] },
      },
    });
    await page.goto(`/dossiers/${d.id}`);
    const lignesAvant = await page.getByTestId("ligne").count();

    const menage = ligne(page, "Ménage de l'ensemble du logement");
    await menage.getByRole("button", { name: "Ajouter un élément" }).click();
    const formMenage = page.getByRole("dialog", { name: "Ajouter un élément au ménage" });
    await formMenage.getByLabel("Élément", { exact: true }).fill("crochets adhésifs");
    await formMenage.getByLabel("Temps (minutes)").fill("10");
    await formMenage.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(menage.getByTestId("detail-menage")).toContainText("Ménage : 30 min au total");
    await expect(menage.getByTestId("detail-menage")).toContainText("crochets adhésifs (10 min)");
    await expect(menage).toContainText(euros("30,00"));

    // Le temps d'un élément se modifie dans le cadre : sols 20 → 15 min.
    await menage.getByRole("button", { name: "Modifier le temps de « sols » (20 min)" }).click();
    await menage.getByRole("textbox", { name: "Temps de « sols » en minutes" }).fill("15");
    await page.keyboard.press("Enter");
    await expect(menage.getByTestId("detail-menage")).toContainText("Ménage : 25 min au total");
    await expect(menage).toContainText(euros("25,00"));

    const detartrage = ligne(page, "Détartrage de l'ensemble du logement");
    await detartrage.getByRole("button", { name: "Ajouter un élément" }).click();
    const formDet = page.getByRole("dialog", { name: "Ajouter un élément au détartrage" });
    await formDet.getByLabel("Pièce").fill("Salle de bains");
    await formDet.getByLabel("Élément", { exact: true }).fill("paroi de douche");
    await formDet.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(detartrage.getByTestId("detail-detartrage")).toContainText("Détartrage : 3 éléments entartrés");
    await expect(detartrage).toContainText(euros((p3.prixCentimes / 100).toFixed(2).replace(".", ",")));
    if (process.env.CAPTURE_DOSSIER) await page.screenshot({ path: path.resolve(process.env.CAPTURE_DOSSIER.replace(/\.png$/, "-menage.png")), fullPage: true });

    await page.reload();
    await expect(page.getByTestId("ligne")).toHaveCount(lignesAvant);
    await expect(ligne(page, "Détartrage de l'ensemble du logement").getByTestId("element-detartrage")).toHaveCount(3);
    const enBase = await prisma.ligne.findFirstOrThrow({ where: { dossierId: d.id, piece: "Détartrage" } });
    expect(enBase.posteId).toBe(p3.id);
  });

  test("points de sécurité : encadré, constats cochés, commentaire, ajout au tableau", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const k = {
      type: "SECURITE", etatEntreeLibelle: "Bon état", observationEntree: null, etatSortieLibelle: "Mauvais état", domaine: "Électricité",
      categorieCode: "ELECTRICITE", quantite: 1, unite: "u", prixEstimeEuros: null, photoRefs: [], incertain: false,
    };
    await prisma.dossier.update({
      where: { id: d.id },
      data: { resultatIA: { horsTableau: [
        { ...k, piece: "Chambre", element: "Détecteur de fumée", observationSortie: "absent", travaux: "Pose d'un détecteur de fumée", posteCode: "DETECTEUR_FUMEE" },
        { ...k, piece: "Salon", element: "Prise", observationSortie: "arrachée", travaux: "Remplacement de la prise", posteCode: null },
      ] } },
    });
    await page.goto(`/dossiers/${d.id}`);
    const encadre = page.getByTestId("points-securite");
    await expect(encadre.getByTestId("point-securite")).toHaveCount(2);
    const detecteur = encadre.getByTestId("point-securite").filter({ hasText: "Détecteur de fumée" });

    await detecteur.getByRole("button", { name: "Absent" }).click();
    await detecteur.getByRole("button", { name: "Date NC" }).click();
    await expect(detecteur.getByRole("button", { name: "Absent" })).toHaveAttribute("aria-pressed", "true");
    await detecteur.getByRole("textbox").fill("Un absent dans la chambre, un autre périmé");
    await detecteur.getByRole("textbox").blur();
    await expect(page.getByText("Enregistré")).toBeVisible();

    const lignesAvant = await page.getByTestId("ligne").count();
    await detecteur.getByRole("button", { name: /^Ajouter au tableau/ }).click();
    await expect(detecteur).toContainText("Ajouté au tableau");
    await expect(page.getByTestId("ligne")).toHaveCount(lignesAvant + 1);
    // Point ajouté par l'agence : catégorie (liste), localisation, constats.
    await encadre.getByRole("button", { name: "Ajouter un point de sécurité" }).click();
    const nouveau = encadre.getByRole("form", { name: "Nouveau point de sécurité" });
    await nouveau.getByLabel("Catégorie").selectOption("Garde-corps");
    await nouveau.getByLabel("Localisation").fill("Balcon");
    await nouveau.getByRole("button", { name: "Ajouter", exact: true }).click();
    const garde = encadre.getByTestId("point-securite").nth(2);
    await expect(garde.getByLabel("Catégorie")).toHaveValue("Garde-corps");
    await garde.getByRole("button", { name: "Déposé" }).click();
    await expect(garde.getByRole("button", { name: "Déposé" })).toHaveAttribute("aria-pressed", "true");
    if (process.env.CAPTURE_DOSSIER) await page.screenshot({ path: path.resolve(process.env.CAPTURE_DOSSIER.replace(/\.png$/, "-securite.png")), fullPage: true });

    await page.reload();
    const apres = page.getByTestId("point-securite").filter({ hasText: "Détecteur de fumée" });
    await expect(apres.getByRole("button", { name: "Date NC" })).toHaveAttribute("aria-pressed", "true");
    await expect(apres.getByRole("textbox")).toHaveValue("Un absent dans la chambre, un autre périmé");
    await expect(apres).toContainText("Ajouté au tableau");
    await expect(ligne(page, "Détecteur de fumée")).toBeVisible();
    const gardeApres = page.getByTestId("point-securite").nth(2);
    await expect(gardeApres.getByLabel(/^Localisation/)).toHaveValue("Balcon");
    await gardeApres.getByRole("button", { name: /^Supprimer le point/ }).click();
    await expect(page.getByTestId("point-securite")).toHaveCount(2);
  });

  // Capture pour la revue visuelle : CAPTURE_DOSSIER=/chemin/dossier.png npm run test:e2e -- tests/e2e/dossier.spec.ts -g capture
  test("capture de l'écran (revue visuelle)", async ({ page, agence }) => {
    test.skip(!process.env.CAPTURE_DOSSIER, "variable CAPTURE_DOSSIER absente");
    const d = await agence.semerDetaille();
    await prisma.ligne.update({ where: { id: d.lignes.Robinet }, data: { surDevis: true, montantDevisCentimes: 45000, origine: "SUR_DEVIS" } });
    await prisma.autreRetenue.create({ data: { dossierId: d.id, libelle: "Provision de 20 % en attente de régularisation des charges", montantCentimes: 12000 } });
    await page.setViewportSize({ width: Number(process.env.CAPTURE_LARGEUR ?? 1440), height: 900 });
    await page.goto(`/dossiers/${d.id}`);
    await expect(page.getByTestId("ligne")).toHaveCount(4);
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: path.resolve(process.env.CAPTURE_DOSSIER!), fullPage: true });
  });
});
