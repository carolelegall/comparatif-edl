import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { servirFichier } from "@/src/fichiers/servir";
import { stockage } from "@/src/stockage/stockage";
import { creerAgenceTest } from "./helpers";

let racine: string;
beforeAll(() => {
  racine = mkdtempSync(path.join(tmpdir(), "edl-stock-"));
  process.env.STOCKAGE = "local";
  process.env.STOCKAGE_DIR = racine;
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

async function dossierAvecFichiers() {
  const agence = await creerAgenceTest();
  const dossier = await prisma.dossier.create({ data: { agenceId: agence.id } });
  const cleDoc = `agences/${agence.id}/dossiers/${dossier.id}/${randomUUID()}.pdf`;
  const clePhoto = `agences/${agence.id}/dossiers/${dossier.id}/${randomUUID()}.jpg`;
  await stockage().ecrire(cleDoc, Buffer.from("%PDF-1.4 doc"), "application/pdf");
  await stockage().ecrire(clePhoto, Buffer.from([0xff, 0xd8, 0xff, 1, 2]), "image/jpeg");
  const doc = await prisma.document.create({
    data: { dossierId: dossier.id, type: "SORTIE", nomFichier: "État des lieux é.pdf", cle: cleDoc, mime: "application/pdf", taille: 12 },
  });
  const photo = await prisma.photo.create({ data: { dossierId: dossier.id, cle: clePhoto, source: "IMPORTEE" } });
  return { agence, doc, photo };
}

describe("servirFichier", () => {
  it("miniature d'une photo : fabriquée une fois, conservée sous {cle}.mini.jpg, puis relue sans recalcul", async () => {
    const { agence, photo } = await dossierAvecFichiers();
    const grande = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#369" } }).jpeg().toBuffer();
    await stockage().ecrire(photo.cle, grande, "image/jpeg");
    const r = await servirFichier(agence.id, photo.id, { miniature: true });
    const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
    expect([m.format, m.width, m.height]).toEqual(["jpeg", 360, 240]);
    const stockee = await stockage().lire(`${photo.cle}.mini.jpg`);
    expect((await sharp(stockee).metadata()).width).toBe(360);
    // Si on remplaçait l'original, la miniature stockée resterait servie : elle n'est pas recalculée.
    await stockage().ecrire(photo.cle, Buffer.from("corrompu"), "image/jpeg");
    const r2 = await servirFichier(agence.id, photo.id, { miniature: true });
    expect(Buffer.from(await r2.arrayBuffer()).equals(stockee)).toBe(true);
  });

  it("document JPEG : servi tel quel, jamais redimensionné", async () => {
    const { agence } = await dossierAvecFichiers();
    const dossier = await prisma.dossier.findFirstOrThrow({ where: { agenceId: agence.id } });
    const grande = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#369" } }).jpeg().toBuffer();
    const cle = `agences/${agence.id}/dossiers/${dossier.id}/${randomUUID()}.jpg`;
    await stockage().ecrire(cle, grande, "image/jpeg");
    const doc = await prisma.document.create({ data: { dossierId: dossier.id, type: "ENTREE", nomFichier: "e.jpg", cle, mime: "image/jpeg", taille: grande.length } });
    const r = await servirFichier(agence.id, doc.id, { miniature: true });
    expect(Buffer.from(await r.arrayBuffer()).equals(grande)).toBe(true);
    await expect(stockage().lire(`${cle}.mini.jpg`)).rejects.toThrow();
  });

  it("image corrompue : l'original est servi (200), pas d'erreur 500", async () => {
    const { agence, photo } = await dossierAvecFichiers(); // contenu factice : pas une vraie image
    const r = await servirFichier(agence.id, photo.id, { miniature: true });
    expect(r.status).toBe(200);
    expect([...Buffer.from(await r.arrayBuffer())]).toEqual([0xff, 0xd8, 0xff, 1, 2]);
  });

  it("sert un document de l'agence avec les bons en-têtes", async () => {
    const { agence, doc } = await dossierAvecFichiers();
    const r = await servirFichier(agence.id, doc.id);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Cache-Control")).toBe("private, max-age=3600");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Content-Disposition")).toBe(`inline; filename*=UTF-8''${encodeURIComponent("État des lieux é.pdf")}`);
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("%PDF-1.4 doc");
  });
  it("sert une photo en image/jpeg", async () => {
    const { agence, photo } = await dossierAvecFichiers();
    const r = await servirFichier(agence.id, photo.id);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/jpeg");
    expect(r.headers.get("Content-Disposition")).toBeNull();
  });
  it("404 pour la photo ou le document d'une autre agence", async () => {
    const { doc, photo } = await dossierAvecFichiers();
    const autre = await creerAgenceTest();
    expect((await servirFichier(autre.id, photo.id)).status).toBe(404);
    expect((await servirFichier(autre.id, doc.id)).status).toBe(404);
  });
  it("404 si l'objet manque dans le stockage, 500 (exception) pour une autre erreur", async () => {
    const { agence, photo } = await dossierAvecFichiers();
    await stockage().supprimer((await prisma.photo.findUniqueOrThrow({ where: { id: photo.id } })).cle);
    expect((await servirFichier(agence.id, photo.id)).status).toBe(404);
    const b = await dossierAvecFichiers();
    const ancien = process.env.STOCKAGE_DIR;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.STOCKAGE_DIR = path.join(import.meta.dirname, "helpers.ts"); // racine = un fichier -> ENOTDIR
    try {
      await expect(servirFichier(b.agence.id, b.doc.id)).rejects.toThrow();
    } finally {
      process.env.STOCKAGE_DIR = ancien;
      spy.mockRestore();
    }
  });
  it("404 pour un identifiant inconnu", async () => {
    const autre = await creerAgenceTest();
    expect((await servirFichier(autre.id, "inconnu")).status).toBe(404);
  });
});

describe("stockage local", () => {
  it("écrit, lit, supprime", async () => {
    const s = stockage();
    await s.ecrire("agences/a/dossiers/d/x.bin", Buffer.from("abc"), "application/octet-stream");
    expect((await s.lire("agences/a/dossiers/d/x.bin")).toString()).toBe("abc");
    await s.supprimer("agences/a/dossiers/d/x.bin");
    await expect(s.lire("agences/a/dossiers/d/x.bin")).rejects.toThrow();
  });
  it("refuse les clés avec .. ou absolues", async () => {
    const s = stockage();
    await expect(s.lire("../secret")).rejects.toThrow(/Clé/);
    await expect(s.ecrire("a/../../b", Buffer.from("x"), "text/plain")).rejects.toThrow(/Clé/);
    await expect(s.lire("/etc/passwd")).rejects.toThrow(/Clé/);
  });
});
