import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { envoyerLogoApi } from "@/src/agence/api";
import { lireLogoImpression, signatureLogoValide, urlLogoImpression } from "@/src/agence/logo-impression";
import { creerAgenceTest } from "./helpers";

let racine: string;
beforeAll(() => {
  racine = mkdtempSync(path.join(tmpdir(), "edl-logo-"));
  process.env.STOCKAGE = "local";
  process.env.STOCKAGE_DIR = racine;
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

async function agenceAvecLogo() {
  const a = await creerAgenceTest();
  const fd = new FormData();
  fd.append("fichier", new File([new Uint8Array(await sharp({ create: { width: 100, height: 50, channels: 3, background: "#036" } }).png().toBuffer())], "l.png"));
  await envoyerLogoApi(a.id, new Request("http://x", { method: "POST", body: fd }));
  return { a, cle: (await prisma.agence.findUniqueOrThrow({ where: { id: a.id } })).logoCle! };
}
const params = (url: string) => new URL(url, "http://x").searchParams;

describe("adresse signée du logo", () => {
  it("valide pour l'agence et le logo visés, refusée si altérée, expirée, ou pour un autre logo / une autre agence", async () => {
    const { a, cle } = await agenceAvecLogo();
    const url = urlLogoImpression(a.id, cle)!;
    const q = params(url);
    expect(signatureLogoValide(a.id, q.get("f"), q.get("exp"), q.get("sig"))).toBe(true);
    expect(signatureLogoValide("autre", q.get("f"), q.get("exp"), q.get("sig"))).toBe(false);
    expect(signatureLogoValide(a.id, "autre.png", q.get("exp"), q.get("sig"))).toBe(false);
    expect(signatureLogoValide(a.id, q.get("f"), q.get("exp"), "0".repeat(64))).toBe(false);
    expect(signatureLogoValide(a.id, q.get("f"), q.get("exp"), null)).toBe(false);
    const vieille = params(urlLogoImpression(a.id, cle, Date.now() - 3600_000)!);
    expect(signatureLogoValide(a.id, vieille.get("f"), vieille.get("exp"), vieille.get("sig"))).toBe(false);
  });

  it("la signature d'une photo ne vaut pas pour un logo (préfixes distincts)", async () => {
    const { signer } = await import("@/src/auth/jetons");
    const { a, cle } = await agenceAvecLogo();
    const f = cle.split("/").pop()!;
    const exp = Date.now() + 60_000;
    const sig = signer(`photo-impression|${a.id}|${f}|${exp}`);
    expect(signatureLogoValide(a.id, f, String(exp), sig)).toBe(false);
  });

  it("lireLogoImpression : octets si la clé est celle du logo courant, sinon null (ancien logo, autre agence)", async () => {
    const { a, cle } = await agenceAvecLogo();
    const f = cle.split("/").pop()!;
    expect((await lireLogoImpression(a.id, f))?.mime).toBe("image/png");
    expect(await lireLogoImpression(a.id, "ancien.png")).toBeNull();
    const autre = await creerAgenceTest();
    expect(await lireLogoImpression(autre.id, f)).toBeNull();
  });

  it("pas de logo -> pas d'adresse", () => {
    expect(urlLogoImpression("x", null)).toBeNull();
  });
});
