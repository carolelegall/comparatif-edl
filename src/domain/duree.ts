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

/** Durée d'occupation en années entières (de date anniversaire à date anniversaire) et jours restants ; null si impossible. */
export function dureeAnsJours(entree: Date | null, sortie: Date | null): { ans: number; jours: number } | null {
  if (!entree || !sortie || sortie.getTime() < entree.getTime()) return null;
  let ans = sortie.getUTCFullYear() - entree.getUTCFullYear();
  const anniversaire = (n: number) => {
    const d = new Date(entree.getTime());
    d.setUTCFullYear(entree.getUTCFullYear() + n);
    return d;
  };
  if (anniversaire(ans).getTime() > sortie.getTime()) ans--;
  const jours = Math.round((sortie.getTime() - anniversaire(ans).getTime()) / MS_PAR_JOUR);
  return { ans, jours };
}

/** « 5 ans et 1 jour », « 1 an », « 200 jours ». */
export function formaterAnsJours(d: { ans: number; jours: number }): string {
  const parties = [
    d.ans > 0 ? `${d.ans} ${d.ans > 1 ? "ans" : "an"}` : null,
    d.jours > 0 ? `${d.jours} ${d.jours > 1 ? "jours" : "jour"}` : null,
  ].filter(Boolean);
  return parties.length ? parties.join(" et ") : "0 jour";
}
