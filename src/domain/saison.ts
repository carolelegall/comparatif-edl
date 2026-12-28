/** Illustration de saison de l'accueil (idée de l'administratrice, 15/12/2026). */
export type Saison =
  | "NOEL" | "NOUVEL_AN" | "HIVER" | "PAQUES" | "PRINTEMPS" | "ETE" | "AUTOMNE"
  | "RENTREE" | "HALLOWEEN" | "PREMIER_MAI" | "HUIT_MAI" | "QUATORZE_JUILLET" | "ONZE_NOVEMBRE"
  | "EPIPHANIE" | "CHANDELEUR" | "SAINT_VALENTIN" | "POISSON_AVRIL" | "FETE_MUSIQUE" | "FETE_MERES" | "FETE_PERES"
  | "TREVE_FIN" | "TREVE_DEBUT";

/** Dimanche de Pâques (calendrier grégorien, algorithme de Meeus/Jones/Butcher), en UTC. */
export function dimanchePaques(annee: number): Date {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(annee, mois - 1, jour));
}

const JOUR_MS = 86_400_000;

/** Fête des mères (France) : dernier dimanche de mai, ou premier dimanche de juin si c'est la Pentecôte. */
export function feteDesMeres(annee: number): Date {
  const fin = new Date(Date.UTC(annee, 4, 31));
  let d = new Date(fin.getTime() - fin.getUTCDay() * JOUR_MS);
  const pentecote = dimanchePaques(annee).getTime() + 49 * JOUR_MS;
  if (d.getTime() === pentecote) d = new Date(d.getTime() + 7 * JOUR_MS);
  return d;
}

/** Fête des pères (France) : troisième dimanche de juin. */
export function feteDesPeres(annee: number): Date {
  const premier = new Date(Date.UTC(annee, 5, 1));
  const premierDimanche = 1 + ((7 - premier.getUTCDay()) % 7);
  return new Date(Date.UTC(annee, 5, premierDimanche + 14));
}

/** Jours fixes (le jour même). */
const JOURS_FIXES: Record<number, Saison> = {
  106: "EPIPHANIE", 202: "CHANDELEUR", 214: "SAINT_VALENTIN", 401: "POISSON_AVRIL", 501: "PREMIER_MAI",
  508: "HUIT_MAI", 621: "FETE_MUSIQUE", 714: "QUATORZE_JUILLET", 1111: "ONZE_NOVEMBRE",
};

/** Saison du jour (date du calendrier de Paris, passée en année / mois 1-12 / jour). */
export function saisonDu(annee: number, mois: number, jour: number): Saison {
  const md = mois * 100 + jour;
  if (JOURS_FIXES[md]) return JOURS_FIXES[md];
  const t = Date.UTC(annee, mois - 1, jour);
  // Fêtes des mères et des pères : toute la semaine, du lundi au dimanche de la fête.
  const semaineDe = (dimanche: Date) => t >= dimanche.getTime() - 6 * JOUR_MS && t <= dimanche.getTime();
  if (semaineDe(feteDesMeres(annee))) return "FETE_MERES";
  if (semaineDe(feteDesPeres(annee))) return "FETE_PERES";
  const paques = dimanchePaques(annee).getTime();
  if (t >= paques - 6 * JOUR_MS && t <= paques + 1 * JOUR_MS) return "PAQUES"; // semaine sainte et lundi de Pâques
  if (md >= 1201 && md <= 1226) return "NOEL";
  if (md >= 1227 || md <= 115) return "NOUVEL_AN";
  if (md >= 325 && md <= 331) return "TREVE_FIN"; // la semaine avant le 1er avril
  if (md < 320) return "HIVER";
  if (md < 621) return "PRINTEMPS";
  if (md >= 901 && md <= 907) return "RENTREE"; // première semaine de septembre
  if (md >= 1024 && md <= 1101) return "HALLOWEEN"; // une semaine avant le 31 octobre, jusqu'au 1er novembre
  if (md >= 1102 && md <= 1108) return "TREVE_DEBUT"; // la semaine qui suit le début de la trêve (1er novembre, jour d'Halloween)
  if (md < 923) return "ETE";
  return "AUTOMNE";
}

/** Saison à Paris pour un instant donné. */
export function saisonA(maintenant: Date): Saison {
  const [j, m, a] = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "numeric", year: "numeric" })
    .format(maintenant).split("/").map(Number);
  return saisonDu(a, m, j);
}
