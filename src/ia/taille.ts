import sharp from "sharp";

export type PhotoIA = { ref: string; page: number; jpeg: Buffer };

export const BUDGET_BASE64 = 30 * 1024 * 1024;
export const MAX_IMAGES = 90;

export const base64Taille = (octets: number) => Math.ceil(octets / 3) * 4;

/**
 * Côté maximal des photos envoyées à l'IA (variable IA_PHOTO_COTE, 1024 px par défaut). L'agence garde les photos en
 * 2048 px ; l'IA n'a pas besoin de cette définition pour voir une tache ou un trou, et chaque image se paie en jetons
 * selon sa surface : 1024 px coûte environ 4 fois moins que 2048 px, et l'analyse est plus rapide.
 */
export function coteMaxPhotoIA(): number {
  const v = Number(process.env.IA_PHOTO_COTE);
  return Number.isInteger(v) && v >= 256 && v <= 2048 ? v : 1024;
}

/** Réduit les photos pour l'IA (jamais agrandies), en JPEG q80 ; une photo illisible est laissée telle quelle. */
export async function reduirePourIA(photos: PhotoIA[], cote: number = coteMaxPhotoIA()): Promise<PhotoIA[]> {
  return Promise.all(
    photos.map(async (p) => {
      try {
        return { ...p, jpeg: await sharp(p.jpeg, { limitInputPixels: 100_000_000 }).resize(cote, cote, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer() };
      } catch {
        return p; // photo illisible par sharp : envoyée telle quelle (l'analyse ne doit pas échouer pour si peu)
      }
    }),
  );
}

/**
 * Fait tenir document + photos dans le budget (taille base64) et le plafond d'images.
 * 1) plafond d'images (les plus petites photos sont retirées) ; 2) ré-encodage réduit (1024 px, q70) ;
 * 3) retrait des plus petites photos. `docOctets` : taille brute du document, `docEstImage` : il compte comme image.
 * Renvoie null si le document seul dépasse le budget.
 */
export async function ajusterTaille(
  docOctets: number,
  docEstImage: boolean,
  photos: PhotoIA[],
  budget: number = BUDGET_BASE64,
): Promise<{ photos: PhotoIA[]; refsRetirees: string[] } | null> {
  const reste = budget - base64Taille(docOctets);
  if (reste < 0) return null;
  const retirees: string[] = [];
  const total = (l: PhotoIA[]) => l.reduce((s, p) => s + base64Taille(p.jpeg.length), 0);
  const retirerPlusPetites = (l: PhotoIA[], garder: (r: PhotoIA[]) => boolean) => {
    const tri = [...l].sort((a, b) => a.jpeg.length - b.jpeg.length);
    while (tri.length && !garder(tri)) retirees.push(tri.shift()!.ref);
    return l.filter((p) => tri.includes(p));
  };

  let courant = photos;
  const maxPhotos = MAX_IMAGES - (docEstImage ? 1 : 0);
  courant = retirerPlusPetites(courant, (r) => r.length <= maxPhotos);
  if (total(courant) > reste) {
    courant = await Promise.all(
      courant.map(async (p) => ({
        ...p,
        jpeg: await sharp(p.jpeg, { limitInputPixels: 100_000_000 }).resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer(),
      })),
    );
  }
  courant = retirerPlusPetites(courant, (r) => total(r) <= reste);
  return { photos: courant, refsRetirees: retirees };
}
