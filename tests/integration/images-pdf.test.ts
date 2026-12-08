import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";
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
      expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(1600);
    }
  });
  it("edl-entree : 3 photos (logo ignoré)", async () => {
    const r = await extrairePhotosPdf(fixture("edl-entree.pdf"));
    expect(r.photos.map((p) => p.page)).toEqual([1, 2, 3]);
  });
  it("edl-110-photos : 90 conservées avec avertissement, ordre par page", async () => {
    const r = await extrairePhotosPdf(fixture("edl-110-photos.pdf"));
    expect(r.photos).toHaveLength(90);
    expect(r.avertissement).toBe("110 photos trouvées, 90 conservées");
    const pages = r.photos.map((p) => p.page);
    expect(pages).toEqual([...pages].sort((a, b) => a - b));
  });
  it("PDF invalide : erreur en français, sans résidu temporaire", async () => {
    const avant = readdirSync(tmpdir()).filter((f) => f.startsWith("edl-img-")).length;
    await expect(extrairePhotosPdf(Buffer.from("%PDF-1.4 pas un vrai pdf"))).rejects.toThrow(/PDF/);
    expect(readdirSync(tmpdir()).filter((f) => f.startsWith("edl-img-")).length).toBe(avant);
  });
  it("réduit à 1600 px max", async () => {
    // Génère un PDF avec une grande image.
    const { PDFDocument } = await import("pdf-lib");
    const grand = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#468" } }).jpeg().toBuffer();
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    page.drawImage(await doc.embedJpg(grand), { x: 0, y: 0, width: 400, height: 200 });
    const r = await extrairePhotosPdf(Buffer.from(await doc.save()));
    const m = await sharp(r.photos[0].data).metadata();
    expect([m.width, m.height]).toEqual([1600, 800]);
  });
});
