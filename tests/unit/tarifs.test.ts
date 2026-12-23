import { coutMicroUsd } from "@/src/ia/tarifs";

test("coût d'un appel au tarif public (millionièmes de dollar)", () => {
  // Opus 5.5 : 92 619 jetons d'entrée à 4 $/M + 12 858 de sortie à 20 $/M ≈ 0,628 $
  expect(coutMicroUsd("claude-opus-5-5", { entree: 92_619, sortie: 12_858, cacheLecture: 0, cacheEcriture: 0 })).toBe(627_636);
  // Cache : lecture 0,20 $/M, écriture 1,25 × 4 $/M
  expect(coutMicroUsd("claude-opus-5-5", { entree: 0, sortie: 0, cacheLecture: 1_000_000, cacheEcriture: 1_000_000 })).toBe(5_200_000);
  expect(coutMicroUsd("claude-sonnet-5-5", { entree: 1_000_000, sortie: 1_000_000, cacheLecture: 0, cacheEcriture: 0 })).toBe(12_000_000);
  // Modèle inconnu : tarif d'Opus 5.5
  expect(coutMicroUsd("modele-inconnu", { entree: 1_000_000, sortie: 0, cacheLecture: 0, cacheEcriture: 0 })).toBe(4_000_000);
});
