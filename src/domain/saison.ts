/** Illustration de saison de l'accueil (idée de l'administratrice, 15/12/2026). */
export type Saison =
  | "NOEL" | "NOUVEL_AN" | "HIVER" | "PAQUES" | "PRINTEMPS" | "ETE" | "AUTOMNE"
  | "RENTREE" | "HALLOWEEN" | "PREMIER_MAI" | "HUIT_MAI" | "QUATORZE_JUILLET" | "ONZE_NOVEMBRE";

/** Dimanche de Pâques (calendrier grégorien, algorithme de Meeus/Jones/Butcher), en UTC. */
export function dimanchePaques(annee: number): Date {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(annee, mois - 1, jour));
}

/** Saison du jour (date du calendrier de Paris, passée en année / mois 1-12 / jour). */
export function saisonDu(annee: number, mois: number, jour: number): Saison {
  const md = mois * 100 + jour;
  // Fêtes nationales : le jour même.
  const fetes: Record<number, Saison> = { 501: "PREMIER_MAI", 508: "HUIT_MAI", 714: "QUATORZE_JUILLET", 1111: "ONZE_NOVEMBRE" };
  if (fetes[md]) return fetes[md];
  const t = Date.UTC(annee, mois - 1, jour);
  const paques = dimanchePaques(annee).getTime();
  const JOUR = 86_400_000;
  if (t >= paques - 6 * JOUR && t <= paques + 1 * JOUR) return "PAQUES"; // semaine sainte et lundi de Pâques
  if (md >= 1201 && md <= 1226) return "NOEL";
  if (md >= 1227 || md <= 115) return "NOUVEL_AN";
  if (md < 320) return "HIVER";
  if (md < 621) return "PRINTEMPS";
  if (md >= 901 && md <= 907) return "RENTREE"; // première semaine de septembre
  if (md >= 1024 && md <= 1101) return "HALLOWEEN"; // une semaine avant le 31 octobre, jusqu'au 1er novembre
  if (md < 923) return "ETE";
  return "AUTOMNE";
}

/** Saison à Paris pour un instant donné. */
export function saisonA(maintenant: Date): Saison {
  const [j, m, a] = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "numeric", year: "numeric" })
    .format(maintenant).split("/").map(Number);
  return saisonDu(a, m, j);
}
