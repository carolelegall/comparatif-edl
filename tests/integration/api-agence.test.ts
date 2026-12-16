import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/src/db";
import {
  envoyerLogoApi, lireIdentiteApi, lireLogoApi, modifierIdentiteApi, retirerLogoApi,
} from "@/src/agence/api";
import { formaterSiren, ligneIdentite, sirenValide } from "@/src/agence/identite";
import { stockage } from "@/src/stockage/stockage";
import { creerAgenceTest } from "./helpers";

let racine: string;
beforeAll(() => {
  racine = mkdtempSync(path.join(tmpdir(), "edl-agence-"));
  process.env.STOCKAGE = "local";
  process.env.STOCKAGE_DIR = racine;
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

const patch = (corps: unknown) =>
  new Request("http://x/api/agence", { method: "PATCH", body: JSON.stringify(corps), headers: { "content-type": "application/json" } });
const fichier = (data: Buffer, nom: string) => {
  const fd = new FormData();
  fd.append("fichier", new File([new Uint8Array(data)], nom));
  return new Request("http://x/api/agence/logo", { method: "POST", body: fd });
};
const png = (l = 300, h = 120) => sharp({ create: { width: l, height: h, channels: 4, background: { r: 0, g: 100, b: 120, alpha: 0.5 } } }).png().toBuffer();
const jpeg = (l = 1600, h = 900) => sharp({ create: { width: l, height: h, channels: 3, background: "#369" } }).jpeg().toBuffer();

describe("SIREN", () => {
  it("accepte un SIREN valide, avec ou sans espaces", () => {
    expect(sirenValide("732829320")).toBe(true);
    expect(sirenValide("732 829 320")).toBe(true);
    expect(formaterSiren("732829320")).toBe("732 829 320");
  });
  it("refuse une clé fausse ou une longueur incorrecte", () => {
    expect(sirenValide("732829321")).toBe(false);
    expect(sirenValide("12345678")).toBe(false);
    expect(sirenValide("73282932A")).toBe(false);
  });
});

describe("identité : pied de page", () => {
  it("assemble les éléments non vides, sans rien si tout est vide", () => {
    expect(ligneIdentite({})).toEqual({ elements: [], mentions: null });
    const r = ligneIdentite({
      raisonSociale: "Immo Test", formeJuridique: "SAS", capital: "10 000 €", adresse: "1 rue A\n44000 Nantes", telephone: "02 40 00 00 00",
      emailContact: "contact@immo.test", rcsVille: "Nantes", rcsNumero: "B 732 829 320", siren: "732829320", mentions: "Carte T CPI 4401 2020",
    });
    expect(r.elements.join(" · ")).toBe(
      "Immo Test · SAS · au capital de 10 000 € · 1 rue A, 44000 Nantes · Tél. 02 40 00 00 00 · contact@immo.test · RCS Nantes B 732 829 320 · SIREN 732 829 320",
    );
    expect(r.mentions).toBe("Carte T CPI 4401 2020");
  });
});

describe("PATCH /api/agence", () => {
  it("persiste, renvoie les valeurs, retire les espaces et vide -> null", async () => {
    const a = await creerAgenceTest();
    const r = await modifierIdentiteApi(a.id, patch({ raisonSociale: "  Immo Test  ", siren: "732 829 320", capital: "", emailContact: "contact@immo.test" }));
    expect(r.status).toBe(200);
    const lu = await (await lireIdentiteApi(a.id)).json();
    expect(lu.raisonSociale).toBe("Immo Test");
    expect(lu.siren).toBe("732829320");
    expect(lu.capital).toBeNull();
    expect(lu.logo).toBeNull();
    expect(lu.nom).toBe("Agence test");
    // Effacer un champ : chaîne vide -> null
    await modifierIdentiteApi(a.id, patch({ raisonSociale: "" }));
    expect((await (await lireIdentiteApi(a.id)).json()).raisonSociale).toBeNull();
  });

  it("refuse un champ non autorisé (agenceId, email, nom) : 400, rien ne change", async () => {
    const a = await creerAgenceTest();
    const autre = await creerAgenceTest();
    for (const corps of [{ agenceId: autre.id }, { email: "x@y.fr" }, { nom: "Pirate" }, { raisonSociale: "OK", id: "z" }]) {
      const r = await modifierIdentiteApi(a.id, patch(corps));
      expect(r.status, JSON.stringify(corps)).toBe(400);
    }
    const bd = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(bd.raisonSociale).toBeNull();
    expect(bd.nom).toBe("Agence test");
  });

  it("SIREN invalide : 400 avec le message et le champ", async () => {
    const a = await creerAgenceTest();
    for (const siren of ["732829321", "123", "abcdefghi"]) {
      const r = await modifierIdentiteApi(a.id, patch({ siren, raisonSociale: "Ne doit pas être enregistré" }));
      expect(r.status).toBe(400);
      const j = await r.json();
      expect(j.erreur).toBe("SIREN invalide (9 chiffres)");
      expect(j.erreurs.siren).toBe("SIREN invalide (9 chiffres)");
    }
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: a.id } })).raisonSociale).toBeNull();
  });

  it("e-mail invalide et textes trop longs : 400 avec message par champ", async () => {
    const a = await creerAgenceTest();
    const r = await modifierIdentiteApi(a.id, patch({ emailContact: "pas-un-mail", capital: "x".repeat(41) }));
    expect(r.status).toBe(400);
    const j = await r.json();
    expect(j.erreurs.emailContact).toBe("Adresse e-mail invalide.");
    expect(j.erreurs.capital).toBe("40 caractères maximum.");
  });
});

describe("PATCH : caractères et lignes", () => {
  it("refuse chaque caractère de contrôle, de séparation Unicode et NUL (400, « Caractère non autorisé »)", async () => {
    const a = await creerAgenceTest();
    const interdits = ["\0", "\x01", "\t", "\v", "\f", "\x1b", "\x7f", "\x85", "\x9f", "\u2028", "\u2029"];
    for (const c of interdits) {
      for (const champ of ["raisonSociale", "mentions", "adresse"]) {
        const r = await modifierIdentiteApi(a.id, patch({ [champ]: `ACME${c}}}x` }));
        expect(r.status, `${champ} ${JSON.stringify(c)}`).toBe(400);
        expect((await r.json()).erreurs[champ]).toBe("Caractère non autorisé");
      }
    }
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: a.id } })).raisonSociale).toBeNull();
  });

  it("un caractère de contrôle en fin de texte n'est pas masqué par le trim", async () => {
    const a = await creerAgenceTest();
    expect((await modifierIdentiteApi(a.id, patch({ capital: "10 000 €\f" }))).status).toBe(400);
  });

  it("champs d'une seule ligne : saut de ligne refusé ; adresse et mentions : \\r\\n et \\r normalisés en \\n", async () => {
    const a = await creerAgenceTest();
    expect((await modifierIdentiteApi(a.id, patch({ raisonSociale: "a\nb" }))).status).toBe(400);
    expect((await modifierIdentiteApi(a.id, patch({ raisonSociale: "a\r\nb" }))).status).toBe(400);
    const r = await modifierIdentiteApi(a.id, patch({ adresse: "1 rue A\r\n44000 Nantes\r75000 X", mentions: "l1\r\nl2" }));
    expect(r.status).toBe(200);
    const bd = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(bd.adresse).toBe("1 rue A\n44000 Nantes\n75000 X");
    expect(bd.mentions).toBe("l1\nl2");
  });

  it("mentions : 6 lignes au maximum", async () => {
    const a = await creerAgenceTest();
    expect((await modifierIdentiteApi(a.id, patch({ mentions: "a\nb\nc\nd\ne\nf" }))).status).toBe(200);
    const r = await modifierIdentiteApi(a.id, patch({ mentions: "a\nb\nc\nd\ne\nf\ng" }));
    expect(r.status).toBe(400);
    expect((await r.json()).erreurs.mentions).toBe("6 lignes au maximum");
  });
});

describe("logo", () => {
  it("refuse un fichier texte (même nommé .png) : 400, rien n'est enregistré", async () => {
    const a = await creerAgenceTest();
    const r = await envoyerLogoApi(a.id, fichier(Buffer.from("bonjour"), "logo.png"));
    expect(r.status).toBe(400);
    expect((await r.json()).erreur).toBe("Format non accepté : PNG ou JPEG uniquement.");
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: a.id } })).logoCle).toBeNull();
  });

  it("refuse un PDF et un fichier de plus de 5 Mo", async () => {
    const a = await creerAgenceTest();
    expect((await envoyerLogoApi(a.id, fichier(Buffer.from("%PDF-1.4\n"), "l.pdf"))).status).toBe(400);
    const gros = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(5 * 1024 * 1024 + 1)]);
    const r = await envoyerLogoApi(a.id, fichier(gros, "gros.jpg"));
    expect(r.status).toBe(413);
    expect((await r.json()).erreur).toBe("Logo trop volumineux (5 Mo maximum).");
  });

  it("PNG conservé en PNG (transparence), JPEG en JPEG, réduits à 800 px ; clé rangée sous l'agence", async () => {
    const a = await creerAgenceTest();
    const r = await envoyerLogoApi(a.id, fichier(await png(1600, 400), "logo.png"));
    expect(r.status).toBe(200);
    const bd = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(bd.logoMime).toBe("image/png");
    expect(bd.logoCle).toMatch(new RegExp(`^agences/${a.id}/logo/[0-9a-f-]{36}\\.png$`));
    const meta = await sharp(await stockage().lire(bd.logoCle!)).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(800);
    expect(meta.hasAlpha).toBe(true);

    await envoyerLogoApi(a.id, fichier(await jpeg(), "logo.jpg"));
    const bd2 = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(bd2.logoMime).toBe("image/jpeg");
    expect(bd2.logoCle).toMatch(/\.jpg$/);
    expect((await sharp(await stockage().lire(bd2.logoCle!)).metadata()).width).toBe(800);
  });

  it("remplacer supprime l'ancien fichier ; retirer supprime le fichier et vide les colonnes", async () => {
    const a = await creerAgenceTest();
    await envoyerLogoApi(a.id, fichier(await png(), "1.png"));
    const ancien = (await prisma.agence.findUniqueOrThrow({ where: { id: a.id } })).logoCle!;
    await envoyerLogoApi(a.id, fichier(await png(200, 200), "2.png"));
    const nouveau = (await prisma.agence.findUniqueOrThrow({ where: { id: a.id } })).logoCle!;
    expect(nouveau).not.toBe(ancien);
    await expect(stockage().lire(ancien)).rejects.toThrow();
    expect(existsSync(path.join(racine, nouveau))).toBe(true);

    const l = await lireLogoApi(a.id);
    expect(l.status).toBe(200);
    expect(l.headers.get("content-type")).toBe("image/png");
    expect(l.headers.get("cache-control")).toMatch(/private/);

    expect((await retirerLogoApi(a.id)).status).toBe(200);
    await expect(stockage().lire(nouveau)).rejects.toThrow();
    const bd = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(bd.logoCle).toBeNull();
    expect(bd.logoMime).toBeNull();
    expect((await lireLogoApi(a.id)).status).toBe(404);
  });

  it("un logo corrompu mais à signature PNG est refusé en 400", async () => {
    const a = await creerAgenceTest();
    const faux = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("n'importe quoi")]);
    const r = await envoyerLogoApi(a.id, fichier(faux, "x.png"));
    expect(r.status).toBe(400);
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: a.id } })).logoCle).toBeNull();
  });
});
