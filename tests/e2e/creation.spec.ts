import path from "node:path";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { prisma } from "@/src/db";
import { cleFichier, stockage } from "@/src/stockage/stockage";
import { test, expect } from "./fixtures";

const fixture = (n: string) => path.resolve("tests/fixtures", n);
const ENTREE = "État des lieux d'entrée";
const SORTIE = "État des lieux de sortie";
const TROP_GROS = "Fichier trop volumineux (plus de 50 Mo). Découpez le PDF en plusieurs parties : vous pouvez déposer jusqu'à 10 fichiers par zone.";
const REFUS = "Format non accepté : PDF, JPEG ou PNG, 50 Mo maximum";

test.describe("Création d'un dossier", () => {
  test("dépôt des deux fixtures → progression → dossier avec des lignes", async ({ page, agence }) => {
    await page.goto("/dossiers/nouveau");
    const lancer = page.getByRole("button", { name: "Lancer l'analyse" });
    await expect(lancer).toBeDisabled();

    const NOM_ACCENTUE = "État des lieux d'entrée – appartement n°3.pdf";
    await page.getByLabel(ENTREE).setInputFiles({ name: NOM_ACCENTUE, mimeType: "application/pdf", buffer: readFileSync(fixture("edl-entree.pdf")) });
    await expect(page.getByText(NOM_ACCENTUE)).toBeVisible();
    await expect(lancer).toBeDisabled(); // une seule zone remplie

    await page.getByLabel(SORTIE).setInputFiles(fixture("edl-sortie.pdf"));
    await page.getByLabel(/Dépôt de garantie/).fill("800,50");
    await expect(lancer).toBeEnabled();
    await lancer.click();

    await expect(page.getByText("Lecture de l'entrée")).toBeVisible();
    await page.waitForURL(/\/dossiers\/(?!nouveau)[^/]+$/, { timeout: 60_000 });
    await expect(page.getByTestId("nb-lignes")).toHaveText(/^[1-9]\d* lignes$/);

    const id = page.url().split("/").pop()!;
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id }, include: { documents: true } });
    expect(d.agenceId).toBe(agence.id);
    expect(d.depotCentimes).toBe(80050); // saisi par l'utilisateur, prioritaire sur l'extraction
    expect(d.documents.find((x) => x.type === "ENTREE")?.nomFichier).toBe(NOM_ACCENTUE);
    expect(d.documents.map((x) => x.type).sort()).toEqual(["ENTREE", "SORTIE"]);
  });

  test("un fichier .txt est refusé, retrait d'un fichier, glisser-déposer réel", async ({ page, agence }) => {
    void agence; // session ouverte par la fixture
    await page.goto("/dossiers/nouveau");
    // Fichier de plus de 50 Mo : refusé tout de suite côté navigateur, avec le message de découpage.
    const enorme = path.join(mkdtempSync(path.join(tmpdir(), "edl-e2e-")), "enorme.pdf");
    writeFileSync(enorme, Buffer.alloc(51 * 1024 * 1024, 65));
    await page.getByLabel(SORTIE).setInputFiles(enorme);
    const zoneSortie = page.locator("section", { has: page.getByLabel(SORTIE) });
    await expect(zoneSortie.locator("p[role=alert]")).toHaveText(TROP_GROS);
    await expect(page.getByText("enorme.pdf")).toHaveCount(0);

    await page.getByLabel(ENTREE).setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("bonjour") });
    await expect(page.locator("section", { has: page.getByLabel(ENTREE) }).locator("p[role=alert]")).toHaveText(REFUS);
    await expect(page.getByText("notes.txt")).toHaveCount(0);

    // Glisser-déposer réel (DataTransfer) sur la zone de sortie.
    const zone = page.getByLabel(SORTIE).locator("..");
    const dt = await page.evaluateHandle(() => {
      const t = new DataTransfer();
      t.items.add(new File(["%PDF-1.4 test"], "sortie-glissee.pdf", { type: "application/pdf" }));
      return t;
    });
    await zone.dispatchEvent("drop", { dataTransfer: dt });
    await expect(page.getByText("sortie-glissee.pdf")).toBeVisible();
    await page.getByRole("button", { name: "Retirer sortie-glissee.pdf" }).click();
    await expect(page.getByText("sortie-glissee.pdf")).toHaveCount(0);
  });

  test("le serveur est seul juge : un faux PDF est refusé avec son message, rien n'est créé", async ({ page, agence }) => {
    await page.goto("/dossiers/nouveau");
    const faux = { name: "faux.pdf", mimeType: "application/pdf", buffer: Buffer.from("ceci n'est pas un pdf") };
    await page.getByLabel(ENTREE).setInputFiles(faux);
    await page.getByLabel(SORTIE).setInputFiles(fixture("edl-sortie.pdf"));
    await page.getByRole("button", { name: "Lancer l'analyse" }).click();
    await expect(page.locator("p[role=alert]")).toHaveText(REFUS);
    expect(await prisma.dossier.count({ where: { agenceId: agence.id } })).toBe(0);
  });

  test("API : non authentifié 401 ; état d'un autre dossier 404 ; relance refusée hors échec", async ({ page, agence, playwright, baseURL }) => {
    const anonyme = await playwright.request.newContext({ baseURL });
    expect((await anonyme.post("/api/dossiers")).status()).toBe(401);
    expect((await anonyme.get("/api/dossiers/x/etat")).status()).toBe(401);
    expect((await anonyme.post("/api/dossiers/x/relancer")).status()).toBe(401);
    await anonyme.dispose();

    const autre = await prisma.agence.create({ data: { nom: "Autre", email: `autre-${Date.now()}@example.test`, motDePasseHash: "x" } });
    const etranger = await prisma.dossier.create({ data: { agenceId: autre.id } });
    expect((await page.request.get(`/api/dossiers/${etranger.id}/etat`)).status()).toBe(404);
    expect((await page.request.post(`/api/dossiers/${etranger.id}/relancer`)).status()).toBe(404);

    const termine = await agence.semer({ adresseLogement: "1 rue A", locataireNom: "A" });
    const rep = await page.request.get(`/api/dossiers/${termine.id}/etat`);
    expect(await rep.json()).toEqual({ etat: "TERMINEE", etape: null, erreur: null });
    expect(rep.headers()["cache-control"]).toContain("no-store");
    expect((await page.request.post(`/api/dossiers/${termine.id}/relancer`)).status()).toBe(409);
    await prisma.agence.delete({ where: { id: autre.id } });
  });

  test("échec : message et bouton Relancer, puis analyse menée à son terme", async ({ page, agence }) => {
    // Dossier avec de vrais documents mais analyse en échec (ex. panne d'IA passée).
    process.env.STOCKAGE = "local";
    process.env.STOCKAGE_DIR = "./.donnees-e2e";
    const d = await prisma.dossier.create({
      data: { agenceId: agence.id, analyse: "ECHEC", erreurAnalyse: "Le service d'analyse est momentanément indisponible. Réessayez." },
    });
    for (const [type, f] of [["ENTREE", "edl-entree.pdf"], ["SORTIE", "edl-sortie.pdf"]] as const) {
      const cle = cleFichier(agence.id, d.id, `${type}-relance`, "pdf");
      const data = readFileSync(fixture(f));
      await stockage().ecrire(cle, data, "application/pdf");
      await prisma.document.create({ data: { dossierId: d.id, type, nomFichier: f, cle, mime: "application/pdf", taille: data.length } });
    }
    // L'écran de progression est monté par la page de création ; ici on exerce l'API de relance.
    const rep = await page.request.post(`/api/dossiers/${d.id}/relancer`);
    expect(rep.status()).toBe(200);
    await expect
      .poll(async () => (await (await page.request.get(`/api/dossiers/${d.id}/etat`)).json()).etat, { timeout: 60_000 })
      .toBe("TERMINEE");
    await page.goto(`/dossiers/${d.id}`);
    await expect(page.getByTestId("nb-lignes")).toHaveText(/^[1-9]\d* lignes$/);
  });

  test("écran de progression en échec : message, Relancer, reprise puis ouverture du dossier", async ({ page, agence }) => {
    void agence; // session ouverte par la fixture
    let echec = true;
    await page.route("**/api/dossiers/*/etat", (route) =>
      echec
        ? route.fulfill({ json: { etat: "ECHEC", etape: null, erreur: "Le document n'a pas pu être lu." } })
        : route.continue(),
    );
    await page.route("**/api/dossiers/*/relancer", (route) => {
      echec = false;
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto("/dossiers/nouveau");
    await page.getByLabel(ENTREE).setInputFiles(fixture("edl-entree.pdf"));
    await page.getByLabel(SORTIE).setInputFiles(fixture("edl-sortie.pdf"));
    await page.getByRole("button", { name: "Lancer l'analyse" }).click();
    await expect(page.getByText("Le document n'a pas pu être lu.")).toBeVisible();
    await page.getByRole("button", { name: "Relancer" }).click();
    await page.waitForURL(/\/dossiers\/(?!nouveau)[^/]+$/, { timeout: 60_000 });
    await expect(page.getByTestId("nb-lignes")).toHaveText(/^[1-9]\d* lignes$/);
  });

  test("API : validations du dépôt (zone vide, dépôt invalide, trop de fichiers ; la limite de 200 Mo est couverte en test unitaire)", async ({ page, agence }) => {
    const octets = readFileSync(fixture("edl-entree.pdf"));
    const poster = (champs: Record<string, number | string>) => {
      const f = new FormData();
      for (const [nom, v] of Object.entries(champs)) {
        if (typeof v === "string") f.append(nom, v);
        else for (let i = 0; i < v; i++) f.append(nom, new Blob([new Uint8Array(octets)], { type: "application/pdf" }), `a${i}.pdf`);
      }
      return page.request.post("/api/dossiers", { multipart: f });
    };

    let rep = await poster({ entree: 1 });
    expect(rep.status()).toBe(400);
    expect((await rep.json()).erreur).toMatch(/sortie/);
    rep = await poster({ entree: 1, sortie: 1, depot: "beaucoup" });
    expect(rep.status()).toBe(400);
    rep = await poster({ entree: 11, sortie: 1 });
    expect(rep.status()).toBe(400);
    rep = await poster({ entree: 1, sortie: 1, depot: "99999999999" });
    expect(rep.status()).toBe(400);
    // Plafond par fichier : un PDF de plus de 50 Mo est refusé, rien n'est créé.
    const enorme = new Blob([Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(51 * 1024 * 1024)])], { type: "application/pdf" });
    const f = new FormData();
    f.append("entree", enorme, "gros.pdf");
    f.append("sortie", new Blob([new Uint8Array(octets)], { type: "application/pdf" }), "s.pdf");
    rep = await page.request.post("/api/dossiers", { multipart: f, timeout: 120_000 });
    expect(rep.status()).toBe(400);
    expect((await rep.json()).erreur).toBe(TROP_GROS);
    expect(await prisma.dossier.count({ where: { agenceId: agence.id } })).toBe(0);
  });

  test("EN_ATTENTE jamais prise en charge : ECHEC « n'a pas pu démarrer », puis relançable", async ({ page, agence }) => {
    const bloque = await prisma.dossier.create({
      data: { agenceId: agence.id, analyse: "EN_ATTENTE", analyseDemandeeLe: new Date(Date.now() - 20 * 60_000) },
    });
    const etat = await (await page.request.get(`/api/dossiers/${bloque.id}/etat`)).json();
    expect(etat).toEqual({ etat: "ECHEC", etape: null, erreur: "L'analyse n'a pas pu démarrer. Relancez-la." });
    expect((await page.request.post(`/api/dossiers/${bloque.id}/relancer`)).status()).toBe(200);
    const recent = await prisma.dossier.create({ data: { agenceId: agence.id, analyse: "EN_ATTENTE", analyseDemandeeLe: new Date() } });
    expect((await page.request.post(`/api/dossiers/${recent.id}/relancer`)).status()).toBe(409);
  });
});
