import { readFileSync } from "node:fs";
import path from "node:path";
import { EdlExtrait } from "@/src/ia/schemas";
import { ErreurIA, FauxClientIA, clientIA } from "@/src/ia/client";
import { extraireEdl } from "@/src/ia/extraire-edl";

const pdf = readFileSync(path.join(import.meta.dirname, "../fixtures/edl-sortie.pdf"));
const base = { pdf, photos: [{ ref: "S1", page: 1, jpeg: Buffer.from([0xff, 0xd8]) }] };

describe("extraireEdl (faux client)", () => {
  it("renvoie la fixture de sortie validée", async () => {
    const r = await extraireEdl(new FauxClientIA(), { ...base, role: "SORTIE" });
    expect(EdlExtrait.safeParse(r).success).toBe(true);
    expect(r.nouvelleAdresseLocataire).toBe("8 rue des Mimosas, 44000 Nantes");
    expect(r.dateEtatDesLieux).toBe("2024-12-01");
    expect(r.depotGarantieEuros).toBe(800);
    expect(r.pieces.length).toBeGreaterThanOrEqual(3);
    expect(r.pieces.flatMap((p) => p.elements).some((e) => e.photoRefs.length > 0)).toBe(true);
  });

  it("choisit la fixture d'entrée selon le rôle", async () => {
    const r = await extraireEdl(new FauxClientIA(), { ...base, role: "ENTREE" });
    expect(r.dateEtatDesLieux).toBe("2021-12-01");
    expect(r.pieces).toHaveLength(4);
    expect(r.nouvelleAdresseLocataire).toBeNull();
  });

  it("accepte une image seule", async () => {
    const r = await extraireEdl(new FauxClientIA(), {
      pdf: null, image: { data: Buffer.from([1]), mime: "image/jpeg" }, photos: [], role: "ENTREE",
    });
    expect(r.pieces.length).toBeGreaterThan(0);
  });

  it("exige exactement un document", async () => {
    await expect(extraireEdl(new FauxClientIA(), { pdf: null, photos: [], role: "ENTREE" })).rejects.toThrow(/exactement un document/);
    await expect(
      extraireEdl(new FauxClientIA(), { pdf, image: { data: Buffer.from([1]), mime: "image/png" }, photos: [], role: "ENTREE" }),
    ).rejects.toThrow(/exactement un document/);
  });

  it("une fixture invalide lève ErreurIA ILLISIBLE", async () => {
    const faux = new FauxClientIA({ extraireEdl: async () => ({ pieces: "n'importe quoi" }) as never });
    await expect(extraireEdl(faux, { ...base, role: "SORTIE" })).rejects.toMatchObject({
      name: "ErreurIA", code: "ILLISIBLE",
    });
  });

  it("propage une erreur forcée", async () => {
    const faux = new FauxClientIA({ erreur: new ErreurIA("REFUS", "refus") });
    await expect(extraireEdl(faux, { ...base, role: "SORTIE" })).rejects.toMatchObject({ code: "REFUS" });
  });

  it("clientIA() renvoie le faux client si IA_FAUSSE est défini", () => {
    vi.stubEnv("IA_FAUSSE", "1");
    expect(clientIA()).toBeInstanceOf(FauxClientIA);
    vi.unstubAllEnvs();
  });
});
