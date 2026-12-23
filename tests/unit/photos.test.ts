import sharp from "sharp";
import { fabriquerMiniature } from "@/src/fichiers/miniature";
import { versJpeg } from "@/src/fichiers/images-pdf";

describe("versJpeg", () => {
  it("convertit un PNG en JPEG (magic bytes)", async () => {
    const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#3a6" } }).png().toBuffer();
    const out = await versJpeg(png);
    expect([...out.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  });
  it("réduit à 2048 px max sans agrandir", async () => {
    const grand = await sharp({ create: { width: 4096, height: 2048, channels: 3, background: "#369" } }).jpeg().toBuffer();
    const m = await sharp(await versJpeg(grand)).metadata();
    expect([m.width, m.height]).toEqual([2048, 1024]);
    const petit = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#369" } }).png().toBuffer();
    const mp = await sharp(await versJpeg(petit)).metadata();
    expect([mp.width, mp.height]).toEqual([300, 200]);
  });
  it("ne ré-encode pas en dessous de 2048 px : 1800 px conservés, qualité 85", async () => {
    const img = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: "#369" } }).jpeg().toBuffer();
    const m = await sharp(await versJpeg(img)).metadata();
    expect([m.width, m.height]).toEqual([1800, 1200]);
    const bruit = await sharp(Buffer.from(Array.from({ length: 600 * 400 * 3 }, (_, i) => (i * 7919) % 256)), { raw: { width: 600, height: 400, channels: 3 } }).png().toBuffer();
    const q85 = (await versJpeg(bruit)).length;
    const q80 = (await sharp(bruit).jpeg({ quality: 80 }).toBuffer()).length;
    expect(q85).toBeGreaterThan(q80);
  });
  it("refuse une image de plus de 100 mégapixels (bombe de décompression)", async () => {
    const bombe = await sharp({ create: { width: 11000, height: 11000, channels: 3, background: "#000" } }).png({ compressionLevel: 9 }).toBuffer();
    await expect(versJpeg(bombe)).rejects.toThrow(/pixel/i);
    await expect(fabriquerMiniature(bombe)).rejects.toThrow(/pixel/i);
  });
  it("applique l'orientation EXIF", async () => {
    const tourne = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#963" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const m = await sharp(await versJpeg(tourne)).metadata();
    expect([m.width, m.height]).toEqual([200, 400]);
  });
});
