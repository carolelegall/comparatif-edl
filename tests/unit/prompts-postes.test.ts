import { readFileSync } from "node:fs";
import { SYSTEM_COMPARAISON } from "@/src/ia/prompts";
import { CODE_FORFAIT_DEPLACEMENT } from "@/src/dossiers/construire-lignes";
import { Comparaison } from "@/src/ia/schemas";

/** Types de constat (pas des postes). */
const TYPES = new Set<string>(Comparaison.shape.constats.element.shape.type.options);

const codes = new Set(
  (JSON.parse(readFileSync("prisma/donnees/postes.json", "utf8")) as { code: string }[]).map((p) => p.code),
);

describe("consignes de comparaison", () => {
  it("ne citent que des postes qui existent dans la bibliothèque", () => {
    const cites = [...SYSTEM_COMPARAISON.matchAll(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+){2,}\b/g)].map((m) => m[0]);
    expect(cites.length).toBeGreaterThan(5);
    expect(cites.filter((c) => !codes.has(c) && !TYPES.has(c))).toEqual([]);
  });
  it("le forfait de prise en charge et déplacement existe", () => {
    expect(codes.has(CODE_FORFAIT_DEPLACEMENT)).toBe(true);
  });
});
