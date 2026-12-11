import type { Etat } from "./etats";

export type CategorieVetuste = {
  code: string;
  libelle: string;
  type: "LINEAIRE" | "SANS_VETUSTE";
  dureeVieAns: number | null;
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
