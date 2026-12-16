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

/** Ajoute n mois à une date (UTC), en restant au dernier jour du mois si besoin (31 janvier + 1 mois = 28 ou 29 février). */
function ajouterMois(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  const jour = d.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(d.getUTCMonth() + n);
  const dernier = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(jour, dernier));
  return r;
}

/** Durée d'occupation en années, mois et jours (de date à date, comme on compte un bail) ; null si impossible. */
export function dureeAnsMoisJours(entree: Date | null, sortie: Date | null): { ans: number; mois: number; jours: number } | null {
  if (!entree || !sortie || sortie.getTime() < entree.getTime()) return null;
  let total = (sortie.getUTCFullYear() - entree.getUTCFullYear()) * 12 + (sortie.getUTCMonth() - entree.getUTCMonth());
  while (total > 0 && ajouterMois(entree, total).getTime() > sortie.getTime()) total--;
  const jours = Math.round((sortie.getTime() - ajouterMois(entree, total).getTime()) / MS_PAR_JOUR);
  return { ans: Math.floor(total / 12), mois: total % 12, jours };
}

/** « 5 ans, 2 mois et 1 jour », « 1 an », « 11 mois et 27 jours ». */
export function formaterAnsMoisJours(d: { ans: number; mois: number; jours: number }): string {
  const parties = [
    d.ans > 0 ? `${d.ans} ${d.ans > 1 ? "ans" : "an"}` : null,
    d.mois > 0 ? `${d.mois} mois` : null,
    d.jours > 0 ? `${d.jours} ${d.jours > 1 ? "jours" : "jour"}` : null,
  ].filter((x): x is string => x !== null);
  if (!parties.length) return "0 jour";
  return parties.length === 1 ? parties[0] : `${parties.slice(0, -1).join(", ")} et ${parties[parties.length - 1]}`;
}
