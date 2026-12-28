import { pieceHabitable, plafondPiece, tauxDefautNettoyage } from "@/src/ia/nettoyage";
import type { EdlExtrait } from "@/src/ia/schemas";

const edl = (pieces: Record<string, (string | null)[]>): EdlExtrait => ({
  logiciel: null, adresseLogement: null, locataireNom: null, proprietaireNom: null, nouvelleAdresseLocataire: null, dateEtatDesLieux: null,
  dateEntreeDansLesLieux: null, depotGarantieEuros: null, champsIncertains: [],
  pieces: Object.entries(pieces).map(([nom, obs]) => ({ nom, elements: obs.map((o, i) => ({ nom: `e${i}`, etatLibelle: "EU", observation: o, photoRefs: [] })) })),
});
const S = "Non nettoyé";

describe("niveau de nettoyage", () => {
  it("garage, extérieurs, clés et compteurs ne sont pas des pièces habitables", () => {
    for (const p of ["Garage", "Extérieurs", "Liste des clefs", "Relevé des compteurs", "Cave", "Boîte aux lettres / annexes", "Balcon"]) expect(pieceHabitable(p)).toBe(false);
    for (const p of ["Cuisine + séjour", "Chambre n°2", "Salle de bains", "WC", "Montée escalier"]) expect(pieceHabitable(p)).toBe(true);
  });
  it("jusqu'à 25 % : ciblé", () => {
    const r = tauxDefautNettoyage(edl({ Cuisine: [S, null, null, null], Chambre: [null, null, null, null], Garage: [S, S, S] }));
    expect(r).toMatchObject({ elements: 8, sales: 1, niveau: "CIBLE" });
    expect(r.pieces.map((p) => p.taux)).toEqual([0.25, 0]);
  });
  it("de 26 à 39 % : approfondi", () => {
    expect(tauxDefautNettoyage(edl({ Cuisine: [S, S, null], Chambre: [S, null, null, null, null] })).niveau).toBe("APPROFONDI");
  });
  it("40 % et plus avec des éléments sales dans au moins 80 % des pièces : complet ; sinon approfondi", () => {
    expect(tauxDefautNettoyage(edl({ Cuisine: [S, S, null], Chambre: [S, null], WC: [S, null] })).niveau).toBe("COMPLET");
    expect(tauxDefautNettoyage(edl({ Cuisine: [S, S, S, S], Chambre: [null, null], WC: [null] })).niveau).toBe("APPROFONDI");
  });
  it("reconnaît les mots courants de la colonne Propreté", () => {
    const r = tauxDefautNettoyage(edl({ Chambre: ["Propreté : Poussière", "poussiéreux extérieur", "Propreté : Non nettoyé", "salissures", "hotte grasse", "Non dégivré", "Rayure(s)", null] }));
    expect(r.sales).toBe(6);
  });
  it("temps maximum par pièce", () => {
    expect(plafondPiece("Cuisine")).toBe(1.5);
    expect(plafondPiece("Cuisine + séjour")).toBeCloseTo(125 / 60);
    expect(plafondPiece("Salle d'eau")).toBeCloseTo(55 / 60);
    expect(plafondPiece("Montée escalier")).toBeNull();
  });
});
