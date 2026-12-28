const FUSEAU = "Europe/Paris";

const fmt = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, day: "2-digit", month: "2-digit", year: "numeric" });

/** jj/mm/aaaa en heure de Paris. */
export function formaterDate(d: Date): string {
  return fmt.format(d);
}

/** Date + 1 mois calendaire (jour ramené au dernier jour du mois d'arrivée si besoin), en heure de Paris. */
export function plusUnMois(d: Date): Date {
  const [j, m, a] = fmt.format(d).split("/").map(Number);
  const cible = new Date(Date.UTC(a, m, 1)); // 1er du mois suivant
  const dernierJour = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  cible.setUTCDate(Math.min(j, dernierJour));
  cible.setUTCHours(12); // midi UTC : reste le même jour civil à Paris
  return cible;
}
