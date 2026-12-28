import sharp from "sharp";
import { ajusterTaille, base64Taille, coteMaxPhotoIA, MAX_IMAGES, reduirePourIA } from "@/src/ia/taille";

async function jpeg(l: number, bruit = true) {
  const raw = Buffer.alloc(l * l * 3);
  if (bruit) for (let i = 0; i < raw.length; i++) raw[i] = (i * 7919 + (i >> 3) * 31) & 255;
  return sharp(raw, { raw: { width: l, height: l, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
}

describe("ajusterTaille", () => {
  it("ne touche à rien sous le budget", async () => {
    const photos = [{ ref: "S1", page: 1, jpeg: await jpeg(64) }];
    const r = await ajusterTaille(1000, false, photos, 10_000_000);
    expect(r).toEqual({ photos, refsRetirees: [] });
  });

  it("renvoie null si le document seul dépasse le budget", async () => {
    expect(await ajusterTaille(9_000_000, false, [], 10_000_000)).toBeNull();
  });

  it("réduit les photos puis retire les plus petites", async () => {
    const grosse = await jpeg(1800);
    const petite = await jpeg(300);
    const photos = [
      { ref: "S1", page: 1, jpeg: grosse },
      { ref: "S2", page: 1, jpeg: petite },
    ];
    // Budget qui tient la grosse réduite mais pas les deux brutes.
    const reduite = await sharp(grosse).resize(1024, 1024, { fit: "inside" }).jpeg({ quality: 70 }).toBuffer();
    const budget = base64Taille(100) + base64Taille(reduite.length) + base64Taille(petite.length) + 10;
    const r = (await ajusterTaille(100, false, photos, budget))!;
    expect(r.refsRetirees).toEqual([]);
    expect(r.photos[0].jpeg.length).toBeLessThan(grosse.length);

    // Budget plus serré : la plus petite saute.
    const serre = base64Taille(100) + base64Taille(reduite.length) + 10;
    const r2 = (await ajusterTaille(100, false, photos, serre))!;
    expect(r2.refsRetirees).toEqual(["S2"]);
    expect(r2.photos.map((p) => p.ref)).toEqual(["S1"]);
  });

  it("plafonne à 90 images, document image compris", async () => {
    const j = await jpeg(16, false);
    const photos = Array.from({ length: 100 }, (_, i) => ({ ref: `S${i + 1}`, page: 1, jpeg: j }));
    expect((await ajusterTaille(10, false, photos))!.photos).toHaveLength(MAX_IMAGES);
    expect((await ajusterTaille(10, true, photos))!.photos).toHaveLength(MAX_IMAGES - 1);
  });
});

describe("reduirePourIA", () => {
  it("ramène les photos à 1024 px de côté au plus, sans agrandir les petites", async () => {
    const grande = await sharp({ create: { width: 2048, height: 1536, channels: 3, background: "#888" } }).jpeg().toBuffer();
    const petite = await sharp({ create: { width: 600, height: 400, channels: 3, background: "#888" } }).jpeg().toBuffer();
    const [g, p] = await reduirePourIA([{ ref: "S1", page: 1, jpeg: grande }, { ref: "S2", page: 2, jpeg: petite }]);
    expect(await sharp(g.jpeg).metadata()).toMatchObject({ width: 1024, height: 768, format: "jpeg" });
    expect(await sharp(p.jpeg).metadata()).toMatchObject({ width: 600, height: 400 });
    expect([g.ref, p.ref]).toEqual(["S1", "S2"]);
  });
  it("côté réglable par IA_PHOTO_COTE (valeurs hors bornes ignorées)", () => {
    process.env.IA_PHOTO_COTE = "768";
    expect(coteMaxPhotoIA()).toBe(768);
    process.env.IA_PHOTO_COTE = "99999";
    expect(coteMaxPhotoIA()).toBe(1024);
    delete process.env.IA_PHOTO_COTE;
  });
});
