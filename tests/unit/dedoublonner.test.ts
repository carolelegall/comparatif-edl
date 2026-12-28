import { dedoublonnerLectures, empreinte, memesPages } from "@/src/ia/dedoublonner";
import type { EdlExtrait } from "@/src/ia/schemas";

const edl = (pieces: Record<string, (string | [string, string | null])[]>, incertains: string[] = []): EdlExtrait => ({
  logiciel: null, adresseLogement: null, locataireNom: null, proprietaireNom: null, nouvelleAdresseLocataire: null, dateEtatDesLieux: null,
  dateEntreeDansLesLieux: null, depotGarantieEuros: null, champsIncertains: incertains,
  pieces: Object.entries(pieces).map(([nom, els]) => ({
    nom,
    elements: els.map((x) => {
      const [n, obs] = Array.isArray(x) ? x : [x, null];
      return { nom: n, etatLibelle: "BE", observation: obs, photoRefs: [] };
    }),
  })),
});

const page1 = { Entrée: ["Porte", "Murs", "Sol"], Séjour: ["Murs", "Sol", "Fenêtre", "Radiateur"] };
const page1Tapee: Record<string, (string | [string, string | null])[]> = { Entrée: ["Porte", ["Murs", "trace"], "Sol"], Séjour: ["Murs", ["Sol", "rayure"], "Fenêtre", "Radiateur"] };
const page2 = { Cuisine: ["Évier", "Plan de travail", "Murs"], "Salle de bains": ["Lavabo", "Douche", "Murs"] };

describe("dédoublonnage des fichiers d'un même rôle", () => {
  it("même contenu, même empreinte", () => {
    expect(empreinte(Buffer.from("abc"))).toBe(empreinte(Buffer.from("abc")));
    expect(empreinte(Buffer.from("abc"))).not.toBe(empreinte(Buffer.from("abd")));
  });
  it("deux versions de la même page : on garde la plus complète", () => {
    const r = dedoublonnerLectures([edl(page1, ["murs illisibles"]), edl(page2), edl(page1Tapee)]);
    expect(r).toEqual({ gardes: [1, 2], ecartes: [0] });
  });
  it("des pages différentes ne sont jamais écartées", () => {
    expect(memesPages(edl(page1), edl(page2))).toBe(false);
    expect(dedoublonnerLectures([edl(page1), edl(page2)])).toEqual({ gardes: [0, 1], ecartes: [] });
  });
  it("une lecture vide n'est pas un doublon", () => {
    expect(memesPages(edl({}), edl({}))).toBe(false);
  });
});
