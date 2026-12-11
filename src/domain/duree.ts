export type ErreurDuree = null | "DATE_MANQUANTE" | "SORTIE_AVANT_ENTREE";

const MS_PAR_JOUR = 86_400_000;

/** Durée d'occupation en années (jours / 365,25), arrondie à 2 décimales. */
export function dureeOccupationAnnees(
  entree: Date | null,
  sortie: Date | null,
): { annees: number | null; erreur: ErreurDuree } {
  if (!entree || !sortie) return { annees: null, erreur: "DATE_MANQUANTE" };
  const jours = (sortie.getTime() - entree.getTime()) / MS_PAR_JOUR;
  if (jours < 0) return { annees: null, erreur: "SORTIE_AVANT_ENTREE" };
  return { annees: Math.round((jours / 365.25) * 100) / 100, erreur: null };
}
