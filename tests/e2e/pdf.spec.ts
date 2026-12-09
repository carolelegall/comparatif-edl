import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { creerJetonImpression } from "@/src/export/jeton-impression";
import { genererPdf } from "@/src/export/pdf";
import { urlPhotoImpression } from "@/src/export/photo-impression";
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
    expect(infos).toMatch(/Title:\s+Imputations – 12 rue des Lilas, 44000 Nantes/);
    expect(nombreImages(pdf)).toBe(2); // les deux photos de la ligne « Murs »
    expect(texte).toContain("Entrée : BE");
    expect(texte).toContain("Sortie : ME");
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

  test("page d'impression : sans session ni jeton -> 404 ; jeton réutilisé, d'une autre agence ou d'un autre dossier -> 404", async ({ agence, playwright, baseURL }) => {
    const d = await agence.semerDetaille();
    const d2 = await agence.semer({ adresseLogement: "Autre dossier", locataireNom: "X" });
    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    try {
      expect((await anonyme.get(`/dossiers/${d.id}/imprimer`)).status()).toBe(404);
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
    await expect(page.getByRole("heading", { name: "Imputations locatives" })).toBeVisible();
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
    expect(disp).toMatch(/^attachment; filename="Imputations-12-rue-des-Lilas-44000-Nantes-\d{4}-\d{2}-\d{2}\.pdf"; filename\*=UTF-8''/);
    expect((await r.body()).subarray(0, 4).toString()).toBe("%PDF");

    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    expect((await anonyme.get(`/api/dossiers/${d.id}/pdf`)).status()).toBe(401);
    await anonyme.dispose();
    expect((await page.request.get(`/api/dossiers/inexistant/pdf`)).status()).toBe(404);
  });

  test("écran du dossier : « Télécharger le PDF » déclenche un téléchargement, « Imprimer » ouvre la page d'impression", async ({ agence, page }) => {
    const d = await agence.semerDetaille();
    await page.goto(`/dossiers/${d.id}`);
    const [telechargement] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Télécharger le PDF" }).click()]);
    expect(telechargement.suggestedFilename()).toMatch(/^Imputations-12-rue-des-Lilas-44000-Nantes-\d{4}-\d{2}-\d{2}\.pdf$/);

    const lien = page.getByRole("link", { name: "Imprimer" });
    await expect(lien).toHaveAttribute("href", `/dossiers/${d.id}/imprimer?imprimer=1`);
    await expect(lien).toHaveAttribute("target", "_blank");
  });

  test("devis, montant manquant, avertissement de lignes incomplètes, retenues ; exemple enregistré si EXEMPLE_PDF", async ({ agence }) => {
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
    for (const attendu of ["Chambre", "Porte de placard", "450,00 €", "Sur devis", "montant manquant", "Autres retenues", "Ménage", "Remplacement des clés", "1 ligne incomplète", "Total dû par le locataire 352,00 €"]) {
      expect(texte, attendu).toContain(attendu);
    }
    if (process.env.EXEMPLE_PDF) writeFileSync(process.env.EXEMPLE_PDF, pdf);
  });
});
