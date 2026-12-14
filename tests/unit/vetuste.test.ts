import { pctLocataire } from "@/src/domain/vetuste";

const rev = { code: "REVETEMENT", libelle: "Revêtements", type: "LINEAIRE", dureeVieAns: 7 } as const;
const carrelage = { code: "L25", libelle: "Carrelage…", type: "LINEAIRE", dureeVieAns: 25 } as const;
const sans = { code: "SANS", libelle: "Sans vétusté", type: "SANS_VETUSTE", dureeVieAns: null } as const;
test("NF franchise 1 an", () => { expect(pctLocataire(rev, "NF", 0.5)).toBe(100); expect(pctLocataire(rev, "NF", 1)).toBe(100); });
test("NF grille 7 ans", () => { expect(pctLocataire(rev, "NF", 3)).toBe(66.67); expect(pctLocataire(rev, "NF", 5)).toBe(33.33); expect(pctLocataire(rev, "NF", 8)).toBe(0); });
test("BE grille", () => { expect(pctLocataire(rev, "BE", 0)).toBe(85.71); expect(pctLocataire(rev, "BE", 3)).toBe(42.86); expect(pctLocataire(rev, "BE", 6)).toBe(0); });
test("EU grille", () => { expect(pctLocataire(rev, "EU", 0)).toBe(40); expect(pctLocataire(rev, "EU", 2)).toBe(13.33); expect(pctLocataire(rev, "EU", 3)).toBe(0); });
test("NC traité comme BE", () => { expect(pctLocataire(rev, "NC", 3)).toBe(42.86); });
test("ME à l'entrée : rien", () => { expect(pctLocataire(rev, "ME", 1)).toBe(0); });
test("durée de vie 25 ans", () => { expect(pctLocataire(carrelage, "NF", 5)).toBe(83.33); });
test("sans vétusté", () => { expect(pctLocataire(sans, "EU", 10)).toBe(100); });
test("durée inconnue", () => { expect(pctLocataire(rev, "NF", null)).toBeNull(); expect(pctLocataire(sans, "NF", null)).toBe(100); });

describe("grille de vétusté (LegalPlace)", () => {
  const peinture = { code: "PEINTURE", libelle: "Peinture", type: "LINEAIRE", dureeVieAns: 7, franchiseAns: 1, tauxAnnuel: 15, partResiduelle: 10 } as const;
  const parquet = { code: "PARQUET", libelle: "Parquet", type: "LINEAIRE", dureeVieAns: 20, franchiseAns: 5, tauxAnnuel: 5, partResiduelle: 25 } as const;

  it("exemple de la page : peinture refaite à l'entrée, 5 ans → 40 % ; 10 ans → part résiduelle de 10 %", () => {
    expect(pctLocataire(peinture, "BE", 5)).toBe(40);
    expect(pctLocataire(peinture, "NF", 5)).toBe(40);
    expect(pctLocataire(peinture, "BE", 10)).toBe(10);
  });

  it("pendant la franchise, tout est dû ; non constaté = bon état ; mauvais état à l'entrée = rien", () => {
    expect(pctLocataire(peinture, "BE", 0.5)).toBe(100);
    expect(pctLocataire(parquet, "BE", 4)).toBe(100);
    expect(pctLocataire(parquet, "NC", 8)).toBe(85); // (8 − 5) × 5 = 15 % d'usure
    expect(pctLocataire(parquet, "ME", 2)).toBe(0);
  });

  it("état d'usage à l'entrée : déjà à mi-vie", () => {
    expect(pctLocataire(peinture, "EU", 1)).toBe(47.5); // 1 + 3,5 = 4,5 ans → (4,5 − 1) × 15 = 52,5 % d'usure
    expect(pctLocataire(parquet, "EU", 2)).toBe(65); // 2 + 10 = 12 ans → (12 − 5) × 5 = 35 % d'usure
    expect(pctLocataire(parquet, "EU", 20)).toBe(25); // plafonné à la part résiduelle
  });

  it("durée inconnue : à compléter", () => {
    expect(pctLocataire(peinture, "BE", null)).toBeNull();
  });
});
