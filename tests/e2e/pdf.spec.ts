import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { creerJetonImpression } from "@/src/export/jeton-impression";
import { genererPdf } from "@/src/export/pdf";
import { urlPhotoImpression } from "@/src/export/photo-impression";
import { urlLogoImpression } from "@/src/agence/logo-impression";
import { NonTrouve } from "@/src/dossiers/depot";
import { StockageLocal } from "@/src/stockage/stockage";
import { test, expect } from "./fixtures";

/**
 * Ces tests tournent côté Playwright (et non vitest) car `genererPdf` charge la page d'impression dans Chromium :
 * il faut un serveur Next réel, celui du harnais e2e (voir playwright.config.ts : APP_URL_INTERNE).
 */

function infosPdf(pdf: Buffer): string {
  const dir = mkdtempSync(path.join(tmpdir(), "edl-pdf-"));
  const f = path.join(dir, "d.pdf");
  writeFileSync(f, pdf);
  return execFileSync("pdfinfo", [f], { encoding: "utf8" });
}
function nombreImages(pdf: Buffer): number {
  const dir = mkdtempSync(path.join(tmpdir(), "edl-pdf-"));
  const f = path.join(dir, "d.pdf");
  writeFileSync(f, pdf);
  return execFileSync("pdfimages", ["-list", f], { encoding: "utf8" }).split("\n").slice(2).filter((l) => /\simage\s/.test(l)).length;
}

/** Texte du PDF (pdftotext), espaces insécables normalisés. */
function texteDuPdf(pdf: Buffer): string {
  const dir = mkdtempSync(path.join(tmpdir(), "edl-pdf-"));
  const f = path.join(dir, "d.pdf");
  writeFileSync(f, pdf);
  return execFileSync("pdftotext", ["-layout", f, "-"], { encoding: "utf8" }).replace(/[\s  ]+/g, " ");
}

test.describe("Impression et PDF", () => {
  test("genererPdf : PDF dont le texte contient le total et chaque pièce", async ({ agence }) => {
    const d = await agence.semerDetaille();
    const pdf = await genererPdf(agence.id, d.id);
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    const texte = texteDuPdf(pdf);
    for (const piece of ["Salon", "Cuisine"]) expect(texte).toContain(piece);
    expect(texte).toContain("Somme à restituer");
    expect(texte).toContain("633,00 €");
    expect(texte).toContain("12 rue des Lilas, 44000 Nantes");
    expect(texte).toContain("Document établi sur la base des états des lieux fournis ; montants proposés, vérifiés et validés par l'agence.");
    expect(texte).toMatch(/Page 1 \/ \d/);
    // A4 portrait, titre du document = adresse du logement.
    const infos = infosPdf(pdf);
    expect(infos).toMatch(/Page size:\s+59[45]\.\d+ x 84[12]\.\d+ pts \(A4\)/);
    expect(infos).toMatch(/Title:\s+Chiffrage estimatif – 12 rue des Lilas, 44000 Nantes/);
    expect(nombreImages(pdf)).toBe(2); // les deux photos de la ligne « Murs »
    expect(texte).toContain("Entrée : BE");
    expect(texte).toContain("Sortie : ME");
  });

  test("PDF : colonnes Vétusté % et Part locataire % séparées, dans l'ordre, valeurs, « à compléter », sans débordement", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    const sans = await prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "SANS" } });
    await prisma.ligne.create({
      data: {
        dossierId: d.id, piece: "Salon", ordrePiece: 0, ordre: 9, element: "Plinthe", travaux: "Remplacement", domaine: "Menuiserie", etatEntree: "BE", etatSortie: "ME",
        unite: "u", quantite: 1, categorieId: sans.id, prixUnitaireCentimes: 2000, origine: "ESTIME_IA", pctLocataire: null,
      },
    });
    // Ordre exact des colonnes (DOM de la page d'impression : le texte du PDF peut passer à la ligne dans l'en-tête).
    await page.goto(`/dossiers/${d.id}/imprimer`);
    const entetes = await page.locator("table.imputations").first().locator("tr.colonnes th").allTextContents();
    expect(entetes).toEqual(["Élément / constat", "Travaux", "Qté", "Unité", "PU TTC", "Vétusté %", "Part locataire %", "Total TTC"]);
    const murs = page.locator("tbody.ligne").filter({ hasText: "Murs" }).first().locator("tr").first().locator("td");
    await expect(murs.nth(4)).toContainText("10,00");
    await expect(murs.nth(5)).toHaveText(/^40\s%$/);
    await expect(murs.nth(6)).toHaveText(/^60\s%$/);
    const plinthe = page.locator("tbody.ligne").filter({ hasText: "Plinthe" }).first().locator("tr").first().locator("td");
    await expect(plinthe.nth(5)).toHaveText("à compléter");
    await expect(plinthe.nth(6)).toHaveText("à compléter");

    // Le PDF lui-même : mêmes valeurs, plus d'« abattement », rien ne dépasse des marges.
    const pdf = await genererPdf(agence.id, d.id);
    const texte = texteDuPdf(pdf);
    expect(texte).toMatch(/Vétusté %/i);
    expect(texte).toMatch(/Part .*locataire %/i);
    expect(texte).toMatch(/10,00 € 40 % 60 % 12,00 €/);
    expect((texte.match(/à compléter/g) ?? []).length).toBe(2);
    expect(texte).not.toContain("abattement");
    const dir = mkdtempSync(path.join(tmpdir(), "edl-pdf-"));
    const f = path.join(dir, "d.pdf");
    writeFileSync(f, pdf);
    const bbox = execFileSync("pdftotext", ["-bbox", f, "-"], { encoding: "utf8" });
    const largeur = Number(/<page width="([\d.]+)"/.exec(bbox)![1]);
    const xMax = [...bbox.matchAll(/xMax="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(Math.max(...xMax)).toBeLessThanOrEqual(largeur - (8 / 25.4) * 72);
    expect(Math.min(...[...bbox.matchAll(/xMin="([\d.]+)"/g)].map((m) => Number(m[1])))).toBeGreaterThanOrEqual((8 / 25.4) * 72);
  });

  test("PDF propriétaire : points de sécurité (analyse et agence), constats, commentaire, prise en charge ; sans montants", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    await prisma.dossier.update({
      where: { id: d.id },
      data: {
        proprietaireNom: "SCI Les Tilleuls",
        resultatIA: { horsTableau: [{
          piece: "Chambre", element: "Détecteur de fumée", type: "SECURITE", etatEntreeLibelle: "Bon état", observationEntree: null, etatSortieLibelle: "Mauvais état",
          observationSortie: "absent", travaux: "Pose", domaine: "Électricité", categorieCode: "ELECTRICITE", posteCode: null, quantite: 1, unite: "u",
          prixEstimeEuros: null, photoRefs: [], incertain: false,
        }] },
        suiviSecurite: {
          "0": { alterations: ["Absent"], commentaire: "Aucun détecteur dans le logement", ligneId: d.lignes.Robinet },
          "m-1": { manuel: { categorie: "Garde-corps", piece: "Balcon", creeLe: "2026-12-16T10:00:00Z" }, alterations: ["Déposé"], commentaire: "Scellement à reprendre" },
        },
      },
    });
    const pdf = await genererPdf(agence.id, d.id, undefined, "securite");
    if (process.env.EXEMPLE_PDF_SECURITE) writeFileSync(process.env.EXEMPLE_PDF_SECURITE, pdf);
    const texte = texteDuPdf(pdf);
    expect(texte).toContain("Document propriétaire");
    expect(texte).toContain("Points de sécurité à traiter");
    expect(texte).toContain("Répartition des travaux");
    expect(texte).toContain("SCI Les Tilleuls");
    for (const t of ["Chambre", "Détecteur de fumée", "Absent", "Aucun détecteur dans le", "Imputé au", "Balcon", "Garde-corps", "Déposé", "Scellement à reprendre", "Propriétaire"]) {
      expect(texte).toContain(t);
    }
    expect(texte).not.toContain("Somme à restituer");
    expect(texte).toContain("Propriétaire");
    expect(texte).not.toContain("Absent, absent");

    expect(infosPdf(pdf)).toMatch(/Title:\s+Document propriétaire – 12 rue des Lilas, 44000 Nantes/);

    const r = await page.request.get(`/api/dossiers/${d.id}/pdf?document=securite`);
    expect(r.headers()["content-disposition"]).toMatch(/^attachment; filename="Proprietaire-12-rue-des-Lilas-44000-Nantes-\d{4}-\d{2}-\d{2}\.pdf"/);

    await page.goto(`/dossiers/${d.id}`);
    const encadre = page.getByTestId("points-securite");
    const [telechargement] = await Promise.all([page.waitForEvent("download"), encadre.getByRole("button", { name: "PDF pour le propriétaire" }).click()]);
    expect(telechargement.suggestedFilename()).toMatch(/^Proprietaire-12-rue-des-Lilas/);
    await expect(encadre.getByRole("link", { name: "Imprimer" })).toHaveAttribute("href", `/dossiers/${d.id}/imprimer?document=securite&imprimer=1`);
  });

  test("genererPdf : dossier d'une autre agence -> NonTrouve", async ({ agence }) => {
    const d = await agence.semerDetaille();
    const autre = await prisma.agence.create({ data: { nom: "Autre", email: `autre-${Date.now()}@example.test`, motDePasseHash: "x" } });
    try {
      await expect(genererPdf(autre.id, d.id)).rejects.toBeInstanceOf(NonTrouve);
    } finally {
      await prisma.agence.delete({ where: { id: autre.id } });
    }
  });

  test("page d'impression : sans session ni jeton -> redirection vers la connexion ; jeton réutilisé, d'une autre agence ou d'un autre dossier -> 404", async ({ agence, playwright, baseURL }) => {
    const d = await agence.semerDetaille();
    const d2 = await agence.semer({ adresseLogement: "Autre dossier", locataireNom: "X" });
    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    try {
      // Sans jeton ni session : retour à la connexion (session fermée ailleurs) ; un jeton invalide reste un 404.
      const redirection = await anonyme.get(`/dossiers/${d.id}/imprimer`, { maxRedirects: 0 });
      expect([307, 308]).toContain(redirection.status());
      expect(redirection.headers()["location"]).toContain("/connexion?raison=session");
      expect((await anonyme.get(`/dossiers/${d.id}/imprimer?jeton=nimporte`)).status()).toBe(404);

      const jeton = await creerJetonImpression(agence.id, d.id);
      expect((await anonyme.get(`/dossiers/${d2.id}/imprimer?jeton=${jeton}`)).status()).toBe(404); // autre dossier
      const ok = await anonyme.get(`/dossiers/${d.id}/imprimer?jeton=${jeton}`);
      expect(ok.status()).toBe(200);
      expect(await ok.text()).toContain("Salon");
      expect((await anonyme.get(`/dossiers/${d.id}/imprimer?jeton=${jeton}`)).status()).toBe(404); // réutilisé

      // Jeton d'une autre agence pour ce dossier : refusé.
      const autre = await prisma.agence.create({ data: { nom: "Autre", email: `autre2-${Date.now()}@example.test`, motDePasseHash: "x" } });
      try {
        const jetonAutre = await creerJetonImpression(autre.id, d.id);
        expect((await anonyme.get(`/dossiers/${d.id}/imprimer?jeton=${jetonAutre}`)).status()).toBe(404);
      } finally {
        await prisma.agence.delete({ where: { id: autre.id } });
      }
    } finally {
      await anonyme.dispose();
    }
  });

  test("route des photos : adresse signée valide seulement ; altérée, expirée, autre photo -> 404", async ({ agence, playwright, baseURL }) => {
    const d = await agence.semerDetaille();
    const photo = await prisma.photo.findFirstOrThrow({ where: { dossierId: d.id } });
    const autre = await prisma.photo.findFirstOrThrow({ where: { dossierId: d.id, id: { not: photo.id } } });
    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    try {
      const url = urlPhotoImpression(d.id, photo.id);
      const ok = await anonyme.get(url);
      expect(ok.status()).toBe(200);
      expect(ok.headers()["content-type"]).toBe("image/jpeg");
      expect((await anonyme.get(`/dossiers/${d.id}/imprimer/photo/${photo.id}`)).status()).toBe(404);
      expect((await anonyme.get(url.replace(photo.id, autre.id))).status()).toBe(404);
      expect((await anonyme.get(url.replace(/sig=./, "sig=0"))).status()).toBe(404);
      expect((await anonyme.get(urlPhotoImpression(d.id, photo.id, Date.now() - 60 * 60_000))).status()).toBe(404);
    } finally {
      await anonyme.dispose();
    }
  });

  test("page d'impression avec session : pas d'en-tête d'application, 404 pour une autre agence", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}/imprimer`);
    await expect(page.getByRole("heading", { name: "Chiffrage estimatif" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Dossiers" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Déconnexion|Se déconnecter/ })).toHaveCount(0);

    const autre = await prisma.agence.create({ data: { nom: "Autre", email: `autre3-${Date.now()}@example.test`, motDePasseHash: "x" } });
    try {
      const dAutre = await prisma.dossier.create({ data: { agenceId: autre.id, adresseLogement: "Secret" } });
      expect((await page.request.get(`/dossiers/${dAutre.id}/imprimer`)).status()).toBe(404);
    } finally {
      await prisma.agence.delete({ where: { id: autre.id } });
    }
  });

  test("API : en-têtes, nom de fichier, 401 sans session, 404 autre agence", async ({ agence, page, playwright, baseURL }) => {
    const d = await agence.semerDetaille();
    const r = await page.request.get(`/api/dossiers/${d.id}/pdf`);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("application/pdf");
    expect(r.headers()["cache-control"]).toBe("no-store");
    const disp = r.headers()["content-disposition"];
    expect(disp).toMatch(/^attachment; filename="Chiffrage-12-rue-des-Lilas-44000-Nantes-\d{4}-\d{2}-\d{2}\.pdf"; filename\*=UTF-8''/);
    expect((await r.body()).subarray(0, 4).toString()).toBe("%PDF");

    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    expect((await anonyme.get(`/api/dossiers/${d.id}/pdf`)).status()).toBe(401);
    await anonyme.dispose();
    expect((await page.request.get(`/api/dossiers/inexistant/pdf`)).status()).toBe(404);
  });

  test("écran du dossier : « Télécharger le PDF » déclenche un téléchargement, « Imprimer » ouvre la page d'impression", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    const [telechargement] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger le PDF" }).click()]);
    expect(telechargement.suggestedFilename()).toMatch(/^Chiffrage-12-rue-des-Lilas-44000-Nantes-\d{4}-\d{2}-\d{2}\.pdf$/);

    const lien = page.getByRole("link", { name: "Imprimer" });
    await expect(lien).toHaveAttribute("href", `/dossiers/${d.id}/imprimer?imprimer=1`);
    await expect(lien).toHaveAttribute("target", "_blank");
  });

  test("PDF : pendant la préparation, le bouton affiche « Préparation du PDF… » puis le fichier est téléchargé", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    let liberer!: () => void;
    const barriere = new Promise<void>((r) => (liberer = r));
    await page.route(`**/api/dossiers/${d.id}/pdf`, async (route) => {
      await barriere;
      await route.continue();
    });
    const [telechargement] = await Promise.all([
      page.waitForEvent("download"),
      (async () => {
        await page.getByRole("button", { name: "Télécharger le PDF" }).click();
        await expect(page.getByRole("button", { name: "Préparation du PDF…" })).toBeDisabled();
        liberer();
      })(),
    ]);
    expect(telechargement.suggestedFilename()).toMatch(/^Chiffrage-12-rue-des-Lilas-44000-Nantes-\d{4}-\d{2}-\d{2}\.pdf$/);
    await expect(page.getByRole("button", { name: "Télécharger le PDF" })).toBeEnabled();
  });

  test("PDF : les erreurs 503, 500 et 404 de la route s'affichent dans un message", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    for (const [status, erreur] of [
      [503, "La génération du PDF est momentanément indisponible, réessayez."],
      [500, "Le PDF n'a pas pu être généré. Réessayez dans un instant."],
      [404, "Dossier introuvable."],
    ] as const) {
      await page.route(`**/api/dossiers/${d.id}/pdf`, (route) => route.fulfill({ status, json: { erreur } }));
      await page.getByRole("button", { name: "Télécharger le PDF" }).click();
      await expect(page.getByText(erreur)).toBeVisible();
      await expect(page.getByRole("button", { name: "Télécharger le PDF" })).toBeEnabled();
      await page.unroute(`**/api/dossiers/${d.id}/pdf`);
    }
  });

  test("PDF : session perdue -> redirection vers la connexion avec explication", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    await prisma.session.deleteMany({ where: { agenceId: agence.id } });
    await page.getByRole("button", { name: "Télécharger le PDF" }).click();
    await expect(page).toHaveURL(/\/connexion\?raison=session/);
    await expect(page.getByTestId("session-perdue")).toContainText("Votre session a été fermée");
  });

  test("identité de l'agence : logo, nom commercial et pied de page sur chaque page ; route du logo signée", async ({ agence, playwright, baseURL }) => {
    const d = await agence.semerDetaille();
    const stock = new StockageLocal("./.donnees-e2e");
    const cle = `agences/${agence.id}/logo/test-logo.png`;
    const maison = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160"><rect x="4" y="4" width="152" height="152" rx="26" fill="#0f5e6c"/><path d="M30 86 80 40l50 46h-14v38H44V86z" fill="#fff"/><rect x="176" y="48" width="280" height="22" rx="5" fill="#0f5e6c"/><rect x="176" y="86" width="190" height="16" rx="4" fill="#9aa5ab"/></svg>';
    await stock.ecrire(cle, await sharp(Buffer.from(maison)).png().toBuffer()); // PNG transparent, 3:1
    await prisma.agence.update({
      where: { id: agence.id },
      data: {
        logoCle: cle, logoMime: "image/png", nomCommercial: "Les Lilas Immobilier", raisonSociale: "Immobilière des Lilas SAS",
        formeJuridique: "SAS", capital: "10 000 €", adresse: "12 rue des Lilas\n44000 Nantes", telephone: "02 40 00 00 00",
        emailContact: "contact@lilas.test", rcsVille: "Nantes", rcsNumero: "B 732 829 320", siren: "732829320",
        mentions: "Carte professionnelle CPI 4401 2020 000 000 001 délivrée par la CCI de Nantes.",
      },
    });
    const pdf = await genererPdf(agence.id, d.id);
    if (process.env.EXEMPLE_IDENTITE) writeFileSync(process.env.EXEMPLE_IDENTITE, pdf);
    const texte = texteDuPdf(pdf);
    expect(texte).toContain("Les Lilas Immobilier");
    expect(texte).toContain("Immobilière des Lilas SAS");
    expect(texte).toContain("au capital de 10 000 €");
    expect(texte).toContain("12 rue des Lilas, 44000 Nantes");
    expect(texte).toContain("RCS Nantes B 732 829 320");
    expect(texte).toContain("SIREN 732 829 320");
    expect(texte).toContain("Carte professionnelle CPI 4401 2020 000 000 001");
    expect(texte).toContain("Document établi sur la base des états des lieux fournis");
    expect(nombreImages(pdf)).toBeGreaterThan(2); // 2 photos + le logo (un PNG transparent compte aussi pour son masque)
    // Le pied d'identité est répété sur chaque page.
    const dir = mkdtempSync(path.join(tmpdir(), "edl-pdf-"));
    const f = path.join(dir, "d.pdf");
    writeFileSync(f, pdf);
    const pages = Number(/Pages:\s+(\d+)/.exec(infosPdf(pdf))![1]);
    for (let p = 1; p <= pages; p++) {
      expect(execFileSync("pdftotext", ["-f", String(p), "-l", String(p), f, "-"], { encoding: "utf8" })).toContain("SIREN 732 829 320");
    }

    // Route du logo : signée, liée à l'agence et au fichier courant ; jamais de session.
    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    try {
      const url = urlLogoImpression(agence.id, cle)!;
      const ok = await anonyme.get(url);
      expect(ok.status()).toBe(200);
      expect(ok.headers()["content-type"]).toBe("image/png");
      expect(ok.headers()["cache-control"]).toMatch(/private/);
      expect((await anonyme.get(`/logo-agence/${agence.id}`)).status()).toBe(404);
      expect((await anonyme.get(url.replace(/sig=./, "sig=0"))).status()).toBe(404);
      expect((await anonyme.get(url.replace(agence.id, "autre-agence"))).status()).toBe(404);
      expect((await anonyme.get(urlLogoImpression(agence.id, cle, Date.now() - 3600_000)!)).status()).toBe(404);
      // Logo remplacé : l'ancienne adresse ne sert plus rien.
      await prisma.agence.update({ where: { id: agence.id }, data: { logoCle: `agences/${agence.id}/logo/autre.png` } });
      expect((await anonyme.get(url)).status()).toBe(404);
    } finally {
      await anonyme.dispose();
    }
  });

  test("identité vide : le PDF s'imprime comme avant (nom de l'agence, aucun pied d'identité)", async ({ agence }) => {
    const d = await agence.semerDetaille();
    const pdf = await genererPdf(agence.id, d.id);
    const texte = texteDuPdf(pdf);
    expect(texte).toContain(agence.nom);
    expect(texte).not.toContain("SIREN");
    expect(texte).not.toContain("RCS");
    expect(texte).toContain("Document établi sur la base des états des lieux fournis");
    expect(nombreImages(pdf)).toBe(2);
  });

  test("identité hostile (insérée en base, hors validation) : aucune requête sortante, mise en page et texte intacts", async ({ agence }) => {
    const d = await agence.semerDetaille();
    const recus: string[] = [];
    const ecoute = createServer((req, res) => { recus.push(req.url ?? ""); res.end(); });
    await new Promise<void>((r) => ecoute.listen(0, "127.0.0.1", r));
    const port = (ecoute.address() as AddressInfo).port;
    try {
      const hostile = `ACME\r}}body{background:url(http://127.0.0.1:${port}/ssrf)}.recap{display:none}`;
      await prisma.agence.update({
        where: { id: agence.id },
        data: { raisonSociale: hostile, mentions: `a\f";}@import url(http://127.0.0.1:${port}/import);\u2028b`, adresse: `x\ty\ry` },
      });
      const texte = texteDuPdf(await genererPdf(agence.id, d.id));
      await new Promise((r) => setTimeout(r, 500));
      expect(recus).toEqual([]);
      expect(texte).toContain("Somme à restituer");
      expect(texte).toContain("633,00 €");
      expect(texte).toContain("Document établi sur la base des états des lieux fournis ; montants proposés, vérifiés et validés par l'agence.");
      expect(texte).toContain("ACME");
    } finally {
      await new Promise((r) => ecoute.close(r));
    }
  });

  test("identité au maximum (tous les champs pleins, mentions sur 6 lignes) : phrase légale, pagination et contenu intacts sur chaque page", async ({ agence }) => {
    const d = await agence.semerDetaille();
    const mot = (n: number, c: string) => Array.from({ length: Math.ceil(n / 10) }, (_, i) => `${c}${String(i).padStart(2, "0")}mot-xx`).join(" ").slice(0, n);
    await prisma.agence.update({
      where: { id: agence.id },
      data: {
        raisonSociale: mot(120, "R"), formeJuridique: mot(60, "F"), capital: mot(40, "C"),
        adresse: [mot(90, "A"), mot(90, "B"), mot(90, "C"), mot(30, "D")].join("\n"), telephone: "0".repeat(30),
        emailContact: `${"e".repeat(100)}@exemple.test`, rcsVille: mot(60, "V"), rcsNumero: mot(30, "N"), siren: "732829320",
        mentions: Array.from({ length: 6 }, (_, i) => mot(83, `M${i}`)).join("\n"),
      },
    });
    const pdf = await genererPdf(agence.id, d.id);
    const dir = mkdtempSync(path.join(tmpdir(), "edl-pdf-"));
    const f = path.join(dir, "d.pdf");
    writeFileSync(f, pdf);
    const infos = infosPdf(pdf);
    const pages = Number(/Pages:\s+(\d+)/.exec(infos)![1]);
    expect(infos).toMatch(/Page size:\s+59[45]\.\d+ x 84[12]\.\d+ pts \(A4\)/);
    for (let p = 1; p <= pages; p++) {
      const t = execFileSync("pdftotext", ["-f", String(p), "-l", String(p), "-layout", f, "-"], { encoding: "utf8" }).replace(/[\s  ]+/g, " ");
      expect(t, `page ${p}`).toContain("Document établi sur la base des états des lieux fournis ; montants proposés, vérifiés et validés par l'agence.");
      expect(t, `page ${p}`).toMatch(new RegExp(`Page ${p} / ${pages}`));
    }
    const tout = texteDuPdf(pdf);
    for (const attendu of ["Salon", "Cuisine", "Murs", "Robinet", "Somme à restituer", "633,00 €"]) expect(tout, attendu).toContain(attendu);
    // Aucun texte du corps ne descend dans la marge basse (la plus grande possible : 45 mm) : y de chaque mot <= hauteur - 45 mm sauf pied.
    const bbox = execFileSync("pdftotext", ["-bbox", f, "-"], { encoding: "utf8" });
    const corps = [...bbox.matchAll(/yMax="([\d.]+)"[^>]*>(Somme|restituer|Robinet|Cuisine)</g)].map((m) => Number(m[1]));
    expect(corps.length).toBeGreaterThan(0);
    for (const y of corps) expect(y).toBeLessThan(841.9 - (45 / 25.4) * 72);
  });

  test("devis, devis sans montant, avertissement des lignes sur devis, retenues ; exemple enregistré si EXEMPLE_PDF", async ({ agence }) => {
    const d = await agence.semerDetaille();
    const sans = await prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "SANS" } });
    const base = { dossierId: d.id, etatEntree: "BE" as const, etatSortie: "ME" as const, unite: "u", quantite: 1, categorieId: sans.id, domaine: "Menuiserie", origine: "SUR_DEVIS" as const };
    await prisma.ligne.create({
      data: { ...base, piece: "Chambre", ordrePiece: 2, ordre: 0, element: "Porte de placard", travaux: "Remplacement de la porte", surDevis: true, montantDevisCentimes: 45000, pctLocataire: 100 },
    });
    await prisma.ligne.create({
      data: { ...base, piece: "Chambre", ordrePiece: 2, ordre: 1, element: "Volet", travaux: "Remplacement du volet roulant", surDevis: true, montantDevisCentimes: null, pctLocataire: 100 },
    });
    // Photos plus parlantes que des aplats pour l'exemple.
    const stock = new StockageLocal("./.donnees-e2e");
    const doc = await prisma.document.findFirstOrThrow({ where: { dossierId: d.id, type: "SORTIE" } });
    const svg = (c1: string, c2: string) =>
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="1600" height="1100" fill="url(#g)"/><rect x="200" y="300" width="500" height="600" fill="#ffffff55"/><circle cx="1100" cy="500" r="220" fill="#00000022"/></svg>`);
    const cle = `agences/${agence.id}/dossiers/${d.id}/chambre.jpg`;
    await stock.ecrire(cle, await sharp(svg("#7aa5b8", "#d9c7a5")).jpeg().toBuffer());
    const photo = await prisma.photo.create({ data: { dossierId: d.id, documentId: doc.id, cle, source: "EXTRAITE", page: 4 } });
    const ligne = await prisma.ligne.findFirstOrThrow({ where: { dossierId: d.id, element: "Porte de placard" } });
    await prisma.lignePhoto.create({ data: { ligneId: ligne.id, photoId: photo.id } });
    // Une photo dont le fichier est absent ne doit pas faire échouer le document.
    const fantome = await prisma.photo.create({ data: { dossierId: d.id, documentId: doc.id, cle: `agences/${agence.id}/dossiers/${d.id}/absente.jpg`, source: "EXTRAITE", page: 5 } });
    const volet = await prisma.ligne.findFirstOrThrow({ where: { dossierId: d.id, element: "Volet" } });
    await prisma.lignePhoto.create({ data: { ligneId: volet.id, photoId: fantome.id } });
    await prisma.dossier.update({ where: { id: d.id }, data: { depotCentimes: 30000 } }); // net retenu 652 € > dépôt : somme due
    // Une photo dont le fichier est corrompu non plus.
    const cleCorrompue = `agences/${agence.id}/dossiers/${d.id}/corrompue.jpg`;
    await stock.ecrire(cleCorrompue, Buffer.from("ceci n'est pas une image"));
    const corrompue = await prisma.photo.create({ data: { dossierId: d.id, documentId: doc.id, cle: cleCorrompue, source: "EXTRAITE", page: 6 } });
    await prisma.lignePhoto.create({ data: { ligneId: volet.id, photoId: corrompue.id } });
    await prisma.autreRetenue.create({ data: { dossierId: d.id, libelle: "Remplacement des clés", montantCentimes: 3500 } });

    const pdf = await genererPdf(agence.id, d.id);
    expect(nombreImages(pdf)).toBe(3); // 2 (Murs) + 1 (Porte) ; la photo au fichier absent et la photo corrompue sont retirées
    const texte = texteDuPdf(pdf);
    for (const attendu of ["Chambre", "Porte de placard", "450,00 €", "Sur devis", "sur devis", "Autres retenues", "Ménage", "Remplacement des clés", "1 ligne sur devis", "Total dû par le locataire 352,00 €"]) {
      expect(texte, attendu).toContain(attendu);
    }
    expect(texte).not.toContain("montant manquant");
    if (process.env.EXEMPLE_PDF) writeFileSync(process.env.EXEMPLE_PDF, pdf);
  });
});
