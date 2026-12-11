import { statutApresOuverture, basculerValidation } from "@/src/domain/statuts";

describe("statutApresOuverture", () => {
  test("A_TRAITER + TERMINEE → EN_COURS", () => {
    expect(statutApresOuverture("A_TRAITER", "TERMINEE")).toBe("EN_COURS");
  });
  test.each(["EN_ATTENTE", "EN_COURS", "ECHEC"] as const)("A_TRAITER + %s inchangé", (a) => {
    expect(statutApresOuverture("A_TRAITER", a)).toBe("A_TRAITER");
  });
  test("autres statuts inchangés", () => {
    expect(statutApresOuverture("EN_COURS", "TERMINEE")).toBe("EN_COURS");
    expect(statutApresOuverture("VALIDE", "TERMINEE")).toBe("VALIDE");
  });
});

describe("basculerValidation", () => {
  test("VALIDE ↔ EN_COURS", () => {
    expect(basculerValidation("VALIDE")).toBe("EN_COURS");
    expect(basculerValidation("EN_COURS")).toBe("VALIDE");
  });
});
