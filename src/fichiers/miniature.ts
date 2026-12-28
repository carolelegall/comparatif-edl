import sharp from "sharp";

export const PIXELS_MAX = 100_000_000;
const COTE_MINIATURE = 360;

/** Clé de la miniature d'une photo (fichier dérivé, supprimé avec la photo). */
export const cleMiniature = (cle: string) => `${cle}.mini.jpg`;
/** Clés à supprimer avec une photo : l'image et sa miniature. */
export const clesPhoto = (cle: string) => [cle, cleMiniature(cle)];

/** Aperçu JPEG de 360 px au plus ; lève si l'image est illisible ou dépasse 100 mégapixels. */
export function fabriquerMiniature(data: Buffer): Promise<Buffer> {
  return sharp(data, { limitInputPixels: PIXELS_MAX })
    .rotate()
    .resize({ width: COTE_MINIATURE, height: COTE_MINIATURE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 75 })
    .toBuffer();
}
