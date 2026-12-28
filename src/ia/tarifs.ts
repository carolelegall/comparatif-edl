/**
 * Tarifs publics de l'API Claude (dollars par million de jetons), pour estimer la dépense d'IA par agence.
 * Écriture en cache (5 min) : 1,25 × le prix d'entrée. À mettre à jour si Anthropic change ses prix.
 */
type Tarif = { entree: number; sortie: number; cacheLecture: number };

const TARIFS: Record<string, Tarif> = {
  "claude-opus-5-5": { entree: 4, sortie: 20, cacheLecture: 0.2 },
  "claude-opus-5": { entree: 5, sortie: 25, cacheLecture: 0.5 },
  "claude-opus-4-8": { entree: 5, sortie: 25, cacheLecture: 0.5 },
  "claude-sonnet-5-5": { entree: 2, sortie: 10, cacheLecture: 0.1 },
  "claude-sonnet-5": { entree: 2, sortie: 10, cacheLecture: 0.2 },
  "claude-haiku-5-5": { entree: 0.1, sortie: 0.5, cacheLecture: 0.01 },
  "claude-fable-5-2": { entree: 8, sortie: 40, cacheLecture: 0.2 },
};
const PAR_DEFAUT = TARIFS["claude-opus-5-5"];

export type Jetons = { entree: number; sortie: number; cacheLecture: number; cacheEcriture: number };

/** Coût d'un appel en millionièmes de dollar (modèle inconnu : tarif de Claude Opus 5.5). */
export function coutMicroUsd(modele: string, j: Jetons): number {
  const t = TARIFS[modele] ?? TARIFS[modele.replace(/-\d{8}$/, "")] ?? PAR_DEFAUT;
  // jetons × $/Mjetons = millionièmes de dollar
  return Math.round(j.entree * t.entree + j.sortie * t.sortie + j.cacheLecture * t.cacheLecture + j.cacheEcriture * t.entree * 1.25);
}
