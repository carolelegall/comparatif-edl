import type { Etat } from "./etats";

export type CategorieVetuste = {
  code: string;
  libelle: string;
  type: "LINEAIRE" | "SANS_VETUSTE";
  dureeVieAns: number | null;
  /** Grille de vétusté (LegalPlace) ; absents : ancien calcul linéaire. */
  franchiseAns?: number | null;
  tauxAnnuel?: number | null;
  partResiduelle?: number | null;
};

const arrondi2 = (x: number) => Math.round(x * 100) / 100;
const borne = (x: number) => Math.min(100, Math.max(0, x));

/**
 * Part (en %) à la charge du locataire selon la vétusté.
 * null si la durée d'occupation est inconnue (hors catégorie sans vétusté).
 */
export function pctLocataire(
  cat: CategorieVetuste,
  etatEntree: Etat,
  dureeAnnees: number | null,
): number | null {
  if (cat.type === "SANS_VETUSTE") return 100;
  if (dureeAnnees === null || cat.dureeVieAns === null) return null;
  if (cat.tauxAnnuel != null) return pctGrille(cat, etatEntree, dureeAnnees);
  const L = cat.dureeVieAns;
  const d = dureeAnnees;
  const etat = etatEntree === "NC" ? "BE" : etatEntree;

  let pct: number;
  switch (etat) {
    case "NF":
      pct = d <= 1 ? 100 : L <= 1 ? 0 : 100 * (1 - (d - 1) / (L - 1));
      break;
    case "BE":
      pct = (100 * (L - 1)) / L - (100 * d) / L;
      break;
    case "EU":
      pct = 40 - (40 * d) / ((3 * L) / 7);
      break;
    default:
      pct = 0;
  }
  return arrondi2(borne(pct));
}

/**
 * Grille de vétusté (LegalPlace, choix de l'administratrice du 14/12/2026) :
 * usure = (années − franchise) × taux annuel, plafonnée à 100 − part résiduelle ; part locataire = 100 − usure.
 * Exemple : peinture (franchise 1 an, 15 %/an, 10 % résiduel), 5 ans d'occupation → 40 % ; 10 ans → 10 %.
 * Années comptées : la durée d'occupation ; élément « état d'usage » à l'entrée : déjà à mi-vie (+ moitié de la durée de vie).
 * Élément en mauvais état à l'entrée : rien n'est imputé. Non constaté : réputé en bon état (art. 1731 du Code civil).
 */
function pctGrille(cat: CategorieVetuste, etatEntree: Etat, dureeAnnees: number): number {
  const etat = etatEntree === "NC" ? "BE" : etatEntree;
  if (etat !== "NF" && etat !== "BE" && etat !== "EU") return 0;
  const annees = dureeAnnees + (etat === "EU" ? (cat.dureeVieAns ?? 0) / 2 : 0);
  const residuelle = cat.partResiduelle ?? 0;
  const usure = Math.min(100 - residuelle, Math.max(0, annees - (cat.franchiseAns ?? 0)) * cat.tauxAnnuel!);
  return arrondi2(borne(100 - usure));
}
