import { choisirPhotosImpression } from "@/src/export/choix-photos";
import type { PhotoVue } from "@/src/dossiers/vue";

const ph = (id: string, role: "ENTREE" | "SORTIE"): PhotoVue => ({ id, role, importee: false });

describe("photos imprimées sous une ligne", () => {
  it("entrée à gauche et sortie à droite quand les deux existent", () => {
    expect(choisirPhotosImpression([ph("s1", "SORTIE"), ph("s2", "SORTIE"), ph("e1", "ENTREE")]).map((p) => p.id)).toEqual(["e1", "s1"]);
  });
  it("sinon deux photos au plus, la sortie d'abord", () => {
    expect(choisirPhotosImpression([ph("s1", "SORTIE"), ph("s2", "SORTIE"), ph("s3", "SORTIE")]).map((p) => p.id)).toEqual(["s1", "s2"]);
    expect(choisirPhotosImpression([ph("e1", "ENTREE")]).map((p) => p.id)).toEqual(["e1"]);
    expect(choisirPhotosImpression([])).toEqual([]);
  });
});
