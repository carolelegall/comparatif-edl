import { readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { extrairePhotosPdf } from "@/src/fichiers/images-pdf";

const fixture = (n: string) => readFileSync(path.join(import.meta.dirname, "../fixtures", n));

describe("extrairePhotosPdf", () => {
  it("edl-sortie : 6 photos (logo ignoré), pages triées, JPEG", async () => {
    const r = await extrairePhotosPdf(fixture("edl-sortie.pdf"));
    expect(r.avertissement).toBeNull();
    expect(r.photos.map((p) => p.page)).toEqual([1, 1, 2, 2, 3, 4]);
    for (const p of r.photos) {
      const m = await sharp(p.data).metadata();
      expect(m.format).toBe("jpeg");
      expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(2048);
    }
  });
  it("edl-entree : 3 photos (logo ignoré)", async () => {
    const r = await extrairePhotosPdf(fixture("edl-entree.pdf"));
    expect(r.photos.map((p) => p.page)).toEqual([1, 2, 3]);
  });
  it("edl-110-photos : toutes conservées (plafond de 300)", async () => {
    const r = await extrairePhotosPdf(fixture("edl-110-photos.pdf"));
    expect(r.photos).toHaveLength(110);
    expect(r.avertissement).toBeNull();
  });
  it("edl-110-photos avec un plafond de 90 : les plus grandes conservées avec avertissement, ordre par page", async () => {
    const r = await extrairePhotosPdf(fixture("edl-110-photos.pdf"), 90);
    expect(r.photos).toHaveLength(90);
    expect(r.avertissement).toBe("110 photos trouvées, 90 conservées");
    const pages = r.photos.map((p) => p.page);
    expect(pages).toEqual([...pages].sort((a, b) => a - b));
    // Les 20 écartées sont les plus petites (surfaces connues du générateur de fixture).
    const attendues = Array.from({ length: 110 }, (_, i) => (220 + (i % 5) * 40) * (220 + (i % 3) * 40))
      .sort((a, b) => b - a)
      .slice(0, 90);
    const obtenues: number[] = [];
    for (const p of r.photos) {
      const m = await sharp(p.data).metadata();
      obtenues.push(m.width! * m.height!);
    }
    expect(obtenues.sort((a, b) => b - a)).toEqual(attendues);
  });
  it("ne compte pas le masque de transparence d'un PNG avec alpha", async () => {
    const { PDFDocument } = await import("pdf-lib");
    const rgba = await sharp({ create: { width: 400, height: 300, channels: 4, background: { r: 200, g: 40, b: 40, alpha: 0.5 } } }).png().toBuffer();
    const doc = await PDFDocument.create();
    doc.addPage().drawImage(await doc.embedPng(rgba), { x: 0, y: 0, width: 200, height: 150 });
    const r = await extrairePhotosPdf(Buffer.from(await doc.save()));
    expect(r.photos).toHaveLength(1);
  });
  it("refuse un PDF de plus de 50 Mo", async () => {
    await expect(extrairePhotosPdf(Buffer.alloc(51 * 1024 * 1024))).rejects.toThrow(/50 Mo/);
  });
  it("PDF invalide : erreur en français, sans résidu temporaire", async () => {
    const avant = readdirSync(tmpdir()).filter((f) => f.startsWith("edl-img-")).length;
    await expect(extrairePhotosPdf(Buffer.from("%PDF-1.4 pas un vrai pdf"))).rejects.toThrow(/corrompu ou protégé/);
    expect(readdirSync(tmpdir()).filter((f) => f.startsWith("edl-img-")).length).toBe(avant);
  });
  it("réduit à 2048 px max", async () => {
    // Génère un PDF avec une grande image.
    const { PDFDocument } = await import("pdf-lib");
    const grand = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#468" } }).jpeg().toBuffer();
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    page.drawImage(await doc.embedJpg(grand), { x: 0, y: 0, width: 400, height: 200 });
    const r = await extrairePhotosPdf(Buffer.from(await doc.save()));
    const m = await sharp(r.photos[0].data).metadata();
    expect([m.width, m.height]).toEqual([2048, 1024]);
  });
});
