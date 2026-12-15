import { dimanchePaques, saisonDu } from "@/src/domain/saison";

test("Pâques", () => {
  expect(dimanchePaques(2026).toISOString().slice(0, 10)).toBe("2026-04-05");
  expect(dimanchePaques(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
  expect(dimanchePaques(2025).toISOString().slice(0, 10)).toBe("2025-04-20");
});

test("saisons", () => {
  expect(saisonDu(2026, 12, 15)).toBe("NOEL");
  expect(saisonDu(2026, 12, 31)).toBe("NOUVEL_AN");
  expect(saisonDu(2027, 1, 10)).toBe("NOUVEL_AN");
  expect(saisonDu(2027, 2, 1)).toBe("HIVER");
  expect(saisonDu(2027, 3, 25)).toBe("PAQUES"); // Pâques le 28 mars 2027
  expect(saisonDu(2027, 3, 29)).toBe("PAQUES"); // lundi de Pâques
  expect(saisonDu(2027, 3, 30)).toBe("PRINTEMPS");
  expect(saisonDu(2027, 7, 14)).toBe("ETE");
  expect(saisonDu(2027, 10, 1)).toBe("AUTOMNE");
});
