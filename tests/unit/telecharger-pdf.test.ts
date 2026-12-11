import { nomFichierDepuisEntete } from "@/src/ui/telecharger-pdf";
import { delaiInterrogation } from "@/src/ui/delai-interrogation";

describe("nomFichierDepuisEntete", () => {
  it("préfère filename* (UTF-8), sinon filename", () => {
    expect(nomFichierDepuisEntete(`attachment; filename="a.pdf"; filename*=UTF-8''Imputations-%C3%A9.pdf`)).toBe("Imputations-é.pdf");
    expect(nomFichierDepuisEntete('attachment; filename="Imputations-x-2026-12-09.pdf"')).toBe("Imputations-x-2026-12-09.pdf");
    expect(nomFichierDepuisEntete(null)).toBeNull();
  });
});

describe("delaiInterrogation", () => {
  it("3 s, puis doublé à chaque échec, plafonné à 30 s", () => {
    expect([0, 1, 2, 3, 4, 10].map(delaiInterrogation)).toEqual([3000, 6000, 12000, 24000, 30000, 30000]);
  });
});
