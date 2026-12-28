/** Rubriques d'un état des lieux qui ne sont pas des pièces (relevés de compteurs…) : affichées « Logement ». */
const RUBRIQUES = /relev[ée]s?\b|compteurs?\b/i;

export function piecePropre(piece: string): string {
  return RUBRIQUES.test(piece) ? "Logement" : piece;
}
