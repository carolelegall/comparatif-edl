import type { PhotoVue } from "@/src/dossiers/vue";

export const PHOTOS_PAR_LIGNE = 2;

/**
 * Photos imprimées sous une ligne (deux au plus). Quand la ligne a une photo d'entrée et une de sortie, on imprime
 * les deux côte à côte, l'entrée à gauche et la sortie à droite, pour comparer. Sinon, la sortie d'abord.
 */
export function choisirPhotosImpression(photos: PhotoVue[]): PhotoVue[] {
  const entree = photos.find((p) => p.role === "ENTREE");
  const sortie = photos.find((p) => p.role === "SORTIE");
  if (entree && sortie) return [entree, sortie];
  return [...photos].sort((a, b) => (a.role === b.role ? 0 : a.role === "SORTIE" ? -1 : 1)).slice(0, PHOTOS_PAR_LIGNE);
}
