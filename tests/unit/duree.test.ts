import { dureeOccupationAnnees, dureeAnsJours, formaterAnsJours } from "@/src/domain/duree";

test("3 ans", () => expect(dureeOccupationAnnees(new Date("2021-12-01"), new Date("2024-12-01")).annees).toBe(3));
test("manquante", () => expect(dureeOccupationAnnees(null, new Date()).erreur).toBe("DATE_MANQUANTE"));
test("inversée", () => expect(dureeOccupationAnnees(new Date("2024-01-01"), new Date("2023-01-01"))).toEqual({ annees: null, erreur: "SORTIE_AVANT_ENTREE" }));

test("durée en années et jours", () => {
  const f = (a: string, b: string) => formaterAnsJours(dureeAnsJours(new Date(a), new Date(b))!);
  expect(f("2021-12-07", "2026-12-08")).toBe("5 ans et 1 jour");
  expect(f("2020-01-01", "2023-01-01")).toBe("3 ans");
  expect(f("2025-03-01", "2026-02-28")).toBe("364 jours");
  expect(f("2024-06-10", "2025-06-30")).toBe("1 an et 20 jours");
  expect(f("2026-01-01", "2026-01-01")).toBe("0 jour");
  expect(dureeAnsJours(new Date("2026-01-02"), new Date("2026-01-01"))).toBeNull();
});
