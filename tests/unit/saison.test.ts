import { dimanchePaques, feteDesMeres, feteDesPeres, saisonDu } from "@/src/domain/saison";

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
  expect(saisonDu(2027, 3, 30)).toBe("TREVE_FIN"); // après Pâques, fin de la semaine de la trêve
  expect(saisonDu(2027, 4, 2)).toBe("PRINTEMPS");
  expect(saisonDu(2027, 7, 15)).toBe("ETE");
  expect(saisonDu(2027, 10, 1)).toBe("AUTOMNE");
});

test("rentrée, Halloween et fêtes nationales", () => {
  expect(saisonDu(2027, 9, 1)).toBe("RENTREE");
  expect(saisonDu(2027, 9, 7)).toBe("RENTREE");
  expect(saisonDu(2027, 9, 8)).toBe("ETE");
  expect(saisonDu(2027, 10, 31)).toBe("HALLOWEEN");
  expect(saisonDu(2027, 10, 24)).toBe("HALLOWEEN");
  expect(saisonDu(2027, 11, 1)).toBe("HALLOWEEN");
  expect(saisonDu(2027, 11, 2)).toBe("TREVE_DEBUT");
  expect(saisonDu(2027, 10, 23)).toBe("AUTOMNE");
  expect(saisonDu(2027, 5, 1)).toBe("PREMIER_MAI");
  expect(saisonDu(2027, 5, 8)).toBe("HUIT_MAI");
  expect(saisonDu(2027, 7, 14)).toBe("QUATORZE_JUILLET");
  expect(saisonDu(2027, 11, 11)).toBe("ONZE_NOVEMBRE");
});

test("fêtes populaires, poisson d'avril et trêve hivernale", () => {
  expect(feteDesMeres(2026).toISOString().slice(0, 10)).toBe("2026-05-31");
  expect(feteDesMeres(2027).toISOString().slice(0, 10)).toBe("2027-05-30");
  expect(feteDesMeres(2028).toISOString().slice(0, 10)).toBe("2028-05-28");
  expect(feteDesPeres(2027).toISOString().slice(0, 10)).toBe("2027-06-20");
  expect(saisonDu(2027, 1, 6)).toBe("EPIPHANIE");
  expect(saisonDu(2027, 2, 2)).toBe("CHANDELEUR");
  expect(saisonDu(2027, 2, 14)).toBe("SAINT_VALENTIN");
  expect(saisonDu(2027, 4, 1)).toBe("POISSON_AVRIL");
  expect(saisonDu(2027, 6, 21)).toBe("FETE_MUSIQUE");
  expect(saisonDu(2027, 5, 24)).toBe("FETE_MERES");
  expect(saisonDu(2027, 5, 30)).toBe("FETE_MERES");
  expect(saisonDu(2027, 6, 14)).toBe("FETE_PERES");
  expect(saisonDu(2026, 3, 25)).toBe("TREVE_FIN");
  expect(saisonDu(2026, 3, 28)).toBe("TREVE_FIN");
  expect(saisonDu(2026, 3, 31)).toBe("PAQUES"); // Pâques le 5 avril 2026 : la semaine de Pâques passe avant
  expect(saisonDu(2027, 11, 2)).toBe("TREVE_DEBUT");
  expect(saisonDu(2027, 11, 8)).toBe("TREVE_DEBUT");
  expect(saisonDu(2027, 11, 9)).toBe("AUTOMNE");
});
