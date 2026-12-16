/**
 * Détail de la ligne de détartrage : les éléments entartrés pièce par pièce. Le forfait dépend du nombre total d'éléments
 * retenus (1-2, 3-7, 8 et plus). L'agence peut retirer un élément ou en ajouter un : le forfait et le texte des travaux
 * sont alors recalculés.
 */

export type ElementDetartrage = { piece: string; texte: string; nombre: number; retire: boolean };
export type DetailDetartrage = { elements: ElementDetartrage[] };

/** Paliers du forfait, du plus petit au plus grand : code du poste de la bibliothèque et nombre minimum d'éléments. */
export const PALIERS_DETARTRAGE = [
  { code: "DETARTRAGE_FORFAIT_1_A_2_ELEMENTS", min: 1 },
  { code: "DETARTRAGE_FORFAIT_3_A_7_ELEMENTS", min: 3 },
  { code: "DETARTRAGE_FORFAIT_8_ELEMENTS_ET_PLUS", min: 8 },
] as const;

/** Nombre total d'éléments retenus. */
export function totalDetartrage(detail: DetailDetartrage): number {
  return detail.elements.filter((e) => !e.retire).reduce((t, e) => t + e.nombre, 0);
}

/** Code du poste du palier atteint (le plus petit palier s'il n'y a aucun élément). */
export function palierDetartrage(total: number): string {
  return [...PALIERS_DETARTRAGE].reverse().find((p) => total >= p.min)?.code ?? PALIERS_DETARTRAGE[0].code;
}

/** Texte des travaux : « Détartrage : 3 éléments entartrés (libellé du forfait). Salle de bains : … ; WC : … ». */
export function texteDetartrage(detail: DetailDetartrage, libelleForfait: string): string {
  const total = totalDetartrage(detail);
  if (total === 0) return "Détartrage : aucun élément retenu.";
  const s = total > 1 ? "s" : "";
  const liste = detail.elements.filter((e) => !e.retire).map((e) => `${e.piece} : ${e.texte}`).join(" ; ");
  return `Détartrage : ${total} élément${s} entartré${s} (${libelleForfait}). ${liste}`;
}

/** Retire ou remet un élément ; null si l'élément n'existe pas. */
export function basculerDetartrage(detail: DetailDetartrage, element: number, retire: boolean): DetailDetartrage | null {
  if (!detail.elements[element]) return null;
  return { elements: detail.elements.map((e, i) => (i === element ? { ...e, retire } : e)) };
}

/** Ajoute un élément entartré (placé après les autres éléments de la même pièce). */
export function ajouterDetartrage(detail: DetailDetartrage, e: { piece: string; texte: string; nombre: number }): DetailDetartrage {
  const nouveau: ElementDetartrage = { piece: e.piece.trim(), texte: e.texte.trim(), nombre: e.nombre, retire: false };
  const dernier = detail.elements.map((x) => x.piece).lastIndexOf(nouveau.piece);
  const elements = [...detail.elements];
  elements.splice(dernier === -1 ? elements.length : dernier + 1, 0, nouveau);
  return { elements };
}

/** Lit un détail enregistré en base (JSON) ; null s'il est absent ou mal formé. */
export function lireDetailDetartrage(v: unknown): DetailDetartrage | null {
  if (!v || typeof v !== "object" || !Array.isArray((v as DetailDetartrage).elements)) return null;
  const elements = (v as DetailDetartrage).elements;
  const ok = elements.every(
    (e) => typeof e?.piece === "string" && typeof e.texte === "string" && typeof e.nombre === "number" && typeof e.retire === "boolean",
  );
  return ok ? { elements } : null;
}
