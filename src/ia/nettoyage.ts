import type { EdlExtrait } from "./schemas";

/** Seuil de déclenchement du nettoyage complet : part des éléments des pièces habitables notés en défaut de nettoyage. */
export const SEUIL_NETTOYAGE_COMPLET = 0.4;

const norme = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Pièces non habitables : comptées à part (garage, extérieurs, cave, clés, compteurs…). */
const NON_HABITABLE = /garage|box|parking|cave|cellier|grenier|exterieur|jardin|terrasse|balcon|cour\b|annexe|boite aux lettres|cle|compteur|releve/;
/** Défaut de nettoyage noté sur un élément. */
const SALE = /non nettoy|mal nettoy|\bsale\b|encrass|crasseu|poussiereu|graisseu/;

export const pieceHabitable = (nom: string) => !NON_HABITABLE.test(norme(nom));

/** Compte, dans les pièces habitables de la sortie, les éléments notés en défaut de nettoyage. */
export function tauxDefautNettoyage(sortie: EdlExtrait): { elements: number; sales: number; taux: number; complet: boolean } {
  let elements = 0;
  let sales = 0;
  for (const p of sortie.pieces) {
    if (!pieceHabitable(p.nom)) continue;
    for (const e of p.elements) {
      elements++;
      if (SALE.test(norme(`${e.etatLibelle} ${e.observation ?? ""}`))) sales++;
    }
  }
  const taux = elements === 0 ? 0 : sales / elements;
  return { elements, sales, taux, complet: elements > 0 && taux >= SEUIL_NETTOYAGE_COMPLET };
}
