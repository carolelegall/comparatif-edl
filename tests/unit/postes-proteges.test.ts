import { readFileSync } from "node:fs";
import postes from "@/prisma/donnees/postes.json";
import { POSTES_PROTEGES } from "@/src/bibliotheque/postes-proteges";

test("tout poste cité par le code de l'analyse est protégé contre la suppression", () => {
  const fichiers = ["src/ia/prompts.ts", "src/dossiers/construire-lignes.ts", "src/domain/detartrage.ts", "src/dossiers/securite.ts", "src/ia/nettoyage.ts"];
  const codes = new Set(postes.map((p) => p.code));
  const cites = new Set(fichiers.flatMap((f) => readFileSync(f, "utf8").match(/\b[A-Z][A-Z0-9_]{6,}\b/g) ?? []).filter((c) => codes.has(c)));
  expect([...cites].filter((c) => !POSTES_PROTEGES.has(c))).toEqual([]);
});
