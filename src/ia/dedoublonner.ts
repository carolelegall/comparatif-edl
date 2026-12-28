import { createHash } from "node:crypto";
import type { EdlExtrait } from "./schemas";

/** Empreinte du contenu d'un fichier : deux dépôts identiques ont la même. */
export const empreinte = (data: Buffer): string => createHash("sha256").update(data).digest("hex");

const norme = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let commun = 0;
  for (const x of a) if (b.has(x)) commun++;
  return commun / (a.size + b.size - commun);
}

const pieces = (e: EdlExtrait) => new Set(e.pieces.map((p) => norme(p.nom)));
const elements = (e: EdlExtrait) => new Set(e.pieces.flatMap((p) => p.elements.map((el) => `${norme(p.nom)}|${norme(el.nom)}`)));
/** Richesse d'une lecture : états et observations renseignés, moins les champs incertains. */
const richesse = (e: EdlExtrait) =>
  e.pieces.reduce((t, p) => t + p.elements.filter((el) => el.etatLibelle.trim()).length + p.elements.filter((el) => el.observation).length, 0) -
  e.champsIncertains.length;

/**
 * Deux fichiers d'un même rôle sont deux versions de la même page (par exemple manuscrite et tapée) quand leurs lectures
 * décrivent presque les mêmes pièces et les mêmes éléments. Des pages différentes d'un même état des lieux ne se
 * recouvrent pas : elles ne sont jamais écartées.
 */
export function memesPages(a: EdlExtrait, b: EdlExtrait): boolean {
  if (a.pieces.length === 0 || b.pieces.length === 0) return false;
  return jaccard(pieces(a), pieces(b)) >= 0.8 && jaccard(elements(a), elements(b)) >= 0.7;
}

/**
 * Écarte les lectures qui sont une autre version d'une page déjà lue, en gardant la plus complète (souvent la version tapée).
 * Renvoie les indices gardés (dans l'ordre) et les indices écartés.
 */
export function dedoublonnerLectures(edls: EdlExtrait[]): { gardes: number[]; ecartes: number[] } {
  const gardes: number[] = [];
  const ecartes: number[] = [];
  for (let i = 0; i < edls.length; i++) {
    const j = gardes.findIndex((g) => memesPages(edls[g], edls[i]));
    if (j === -1) {
      gardes.push(i);
    } else if (richesse(edls[i]) > richesse(edls[gardes[j]])) {
      ecartes.push(gardes[j]);
      gardes[j] = i;
    } else {
      ecartes.push(i);
    }
  }
  return { gardes: gardes.sort((x, y) => x - y), ecartes: ecartes.sort((x, y) => x - y) };
}
