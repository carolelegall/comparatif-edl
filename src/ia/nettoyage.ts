import type { EdlExtrait } from "./schemas";

/** Paliers de nettoyage, sur les éléments des pièces habitables de la sortie (règles de l'administratrice, 9/12/2026). */
export const SEUIL_CIBLE = 0.25; // jusqu'à 25 % : nettoyage ciblé, au temps passé
export const SEUIL_COMPLET = 0.4; // 40 % et plus, avec des éléments sales dans au moins 80 % des pièces : complet
export const SEUIL_PIECES_COMPLET = 0.8;

export type NiveauNettoyage = "CIBLE" | "APPROFONDI" | "COMPLET";

const norme = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Pièces non habitables : comptées à part (garage, cave, extérieurs, balcon, clés, compteurs…). */
const NON_HABITABLE = /garage|box|parking|cave|cellier|grenier|exterieur|jardin|terrasse|balcon|cour\b|annexe|boite aux lettres|cle|compteur|releve/;
/** Défaut de nettoyage noté sur un élément. */
const SALE = /non nettoy|mal nettoy|a nettoyer|nettoyage a (prevoir|faire)|\bsales?\b|salet|saliss|encrass|crass|poussier|graiss|\bgras(se)?\b|non degivr/;

export const pieceHabitable = (nom: string) => !NON_HABITABLE.test(norme(nom));

export type BilanNettoyage = {
  elements: number;
  sales: number;
  taux: number;
  pieces: { nom: string; elements: number; sales: number; taux: number }[];
  /** Part des pièces habitables qui ont au moins un élément sale. */
  tauxPiecesTouchees: number;
  niveau: NiveauNettoyage;
};

/** Compte, pièce par pièce puis pour tout le logement, les éléments habitables notés en défaut de nettoyage. */
export function tauxDefautNettoyage(sortie: EdlExtrait): BilanNettoyage {
  const pieces = sortie.pieces
    .filter((p) => pieceHabitable(p.nom))
    .map((p) => {
      const sales = p.elements.filter((e) => SALE.test(norme(`${e.etatLibelle} ${e.observation ?? ""}`))).length;
      return { nom: p.nom, elements: p.elements.length, sales, taux: p.elements.length ? sales / p.elements.length : 0 };
    });
  const elements = pieces.reduce((t, p) => t + p.elements, 0);
  const sales = pieces.reduce((t, p) => t + p.sales, 0);
  const taux = elements === 0 ? 0 : sales / elements;
  const tauxPiecesTouchees = pieces.length === 0 ? 0 : pieces.filter((p) => p.sales > 0).length / pieces.length;
  const niveau: NiveauNettoyage =
    taux <= SEUIL_CIBLE ? "CIBLE" : taux >= SEUIL_COMPLET && tauxPiecesTouchees >= SEUIL_PIECES_COMPLET ? "COMPLET" : "APPROFONDI";
  return { elements, sales, taux, pieces, tauxPiecesTouchees, niveau };
}

/**
 * Temps maximum de ménage d'une pièce (en heures) : au-delà, on facture le nettoyage de la pièce entière.
 * Une pièce double (« Cuisine + séjour ») additionne ses parties. null si la pièce n'a pas de temps de référence.
 */
export function plafondPiece(nom: string): number | null {
  const n = norme(nom);
  const minutes = [
    [/cuisine/, 90],
    [/salle de bain|salle d.eau|sdb/, 55],
    [/\bwc\b|toilette/, 25],
    [/sejour|salon/, 35],
    [/chambre/, 25],
    [/entree|acces/, 20],
  ] as const;
  const total = minutes.reduce((t, [motif, m]) => t + (motif.test(n) ? m : 0), 0);
  return total > 0 ? total / 60 : null;
}
