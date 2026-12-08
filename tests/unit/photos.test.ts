import sharp from "sharp";
import { versJpeg } from "@/src/fichiers/images-pdf";

describe("versJpeg", () => {
  it("convertit un PNG en JPEG (magic bytes)", async () => {
    const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#3a6" } }).png().toBuffer();
    const out = await versJpeg(png);
    expect([...out.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  });
  it("réduit à 1600 px max sans agrandir", async () => {
    const grand = await sharp({ create: { width: 3200, height: 1600, channels: 3, background: "#369" } }).jpeg().toBuffer();
    const m = await sharp(await versJpeg(grand)).metadata();
    expect([m.width, m.height]).toEqual([1600, 800]);
    const petit = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#369" } }).png().toBuffer();
    const mp = await sharp(await versJpeg(petit)).metadata();
    expect([mp.width, mp.height]).toEqual([300, 200]);
  });
  it("applique l'orientation EXIF", async () => {
    const tourne = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#963" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const m = await sharp(await versJpeg(tourne)).metadata();
    expect([m.width, m.height]).toEqual([200, 400]);
  });
});
