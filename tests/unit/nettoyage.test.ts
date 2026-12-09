import { pieceHabitable, tauxDefautNettoyage } from "@/src/ia/nettoyage";
import type { EdlExtrait } from "@/src/ia/schemas";

const edl = (pieces: Record<string, (string | null)[]>): EdlExtrait => ({
  logiciel: null, adresseLogement: null, locataireNom: null, nouvelleAdresseLocataire: null, dateEtatDesLieux: null,
  dateEntreeDansLesLieux: null, depotGarantieEuros: null, champsIncertains: [],
  pieces: Object.entries(pieces).map(([nom, obs]) => ({ nom, elements: obs.map((o, i) => ({ nom: `e${i}`, etatLibelle: "EU", observation: o, photoRefs: [] })) })),
});

describe("déclenchement du nettoyage complet", () => {
  it("garage, extérieurs, clés et compteurs ne sont pas des pièces habitables", () => {
    for (const p of ["Garage", "Extérieurs", "Liste des clefs", "Relevé des compteurs", "Cave", "Boîte aux lettres / annexes"]) expect(pieceHabitable(p)).toBe(false);
    for (const p of ["Cuisine + séjour", "Chambre n°2", "Salle de bains", "WC", "Montée escalier"]) expect(pieceHabitable(p)).toBe(true);
  });
  it("s'applique à partir de 40 % d'éléments en défaut de nettoyage dans les pièces habitables", () => {
    const sale = edl({ Cuisine: ["Non nettoyé", "Non nettoyé - taches", null, null, "rayure"], Garage: [null, null, null, null, null, null] });
    expect(tauxDefautNettoyage(sale)).toMatchObject({ elements: 5, sales: 2, complet: true });
    const propre = edl({ Cuisine: ["Non nettoyé", null, null, null, null], Garage: ["Non nettoyé", "Non nettoyé"] });
    expect(tauxDefautNettoyage(propre)).toMatchObject({ elements: 5, sales: 1, complet: false });
    expect(tauxDefautNettoyage(edl({}))).toMatchObject({ elements: 0, complet: false });
  });
});
