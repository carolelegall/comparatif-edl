import { dureeOccupationAnnees } from "@/src/domain/duree";

test("3 ans", () => expect(dureeOccupationAnnees(new Date("2021-12-01"), new Date("2024-12-01")).annees).toBe(3));
test("manquante", () => expect(dureeOccupationAnnees(null, new Date()).erreur).toBe("DATE_MANQUANTE"));
test("inversée", () => expect(dureeOccupationAnnees(new Date("2024-01-01"), new Date("2023-01-01"))).toEqual({ annees: null, erreur: "SORTIE_AVANT_ENTREE" }));
