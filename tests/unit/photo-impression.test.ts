import { signaturePhotoValide, urlPhotoImpression } from "@/src/export/photo-impression";

const parties = (url: string) => {
  const u = new URL(url, "http://x");
  return { exp: u.searchParams.get("exp"), sig: u.searchParams.get("sig") };
};

describe("adresse signée d'une photo d'impression", () => {
  it("accepte l'adresse émise, pour cette photo de ce dossier seulement", () => {
    const { exp, sig } = parties(urlPhotoImpression("d1", "p1"));
    expect(signaturePhotoValide("d1", "p1", exp, sig)).toBe(true);
    expect(signaturePhotoValide("d1", "p2", exp, sig)).toBe(false);
    expect(signaturePhotoValide("d2", "p1", exp, sig)).toBe(false);
  });

  it("refuse une adresse expirée, une signature altérée ou absente", () => {
    const t = Date.now();
    const { exp, sig } = parties(urlPhotoImpression("d1", "p1", t - 10 * 60_000));
    expect(signaturePhotoValide("d1", "p1", exp, sig, t)).toBe(false);
    const ok = parties(urlPhotoImpression("d1", "p1"));
    expect(signaturePhotoValide("d1", "p1", String(Number(ok.exp) + 1), ok.sig)).toBe(false);
    expect(signaturePhotoValide("d1", "p1", ok.exp, "0".repeat(64))).toBe(false);
    expect(signaturePhotoValide("d1", "p1", ok.exp, null)).toBe(false);
    expect(signaturePhotoValide("d1", "p1", null, ok.sig)).toBe(false);
  });
});
