import sharp from "sharp";
import { prisma } from "@/src/db";
import { lireEtatDossier } from "@/src/dossiers/vue-serveur";
import type { EtatDossierVue } from "@/src/dossiers/vue";
import { stockage } from "@/src/stockage/stockage";
import type { ImageImpression } from "@/src/ui/document-imputations";

const COTE_IMPRESSION = 1000; // px : net à l'impression comme au zoom, sans alourdir inutilement le PDF
const PIXELS_MAX = 100_000_000;
const PHOTOS_PAR_LIGNE = 2;
const LECTURES_SIMULTANEES = 6;

export type DonneesImpression = {
  agenceNom: string;
  etat: EtatDossierVue;
  images: Record<string, ImageImpression[]>;
};

/** Photo stockée → JPEG q85 de 1000 px au plus, en data URI ; null si le fichier est absent, illisible ou trop grand. */
async function photoEnDataUri(cle: string): Promise<string | null> {
  try {
    const original = await stockage().lire(cle);
    const jpeg = await sharp(original, { limitInputPixels: PIXELS_MAX })
      .rotate()
      .resize({ width: COTE_IMPRESSION, height: COTE_IMPRESSION, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch (e) {
    console.error("Photo ignorée à l'impression", cle, e);
    return null;
  }
}

/** Exécute `f` sur chaque élément, `n` à la fois. */
async function parLots<T>(elements: T[], n: number, f: (e: T) => Promise<void>): Promise<void> {
  let suivant = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, elements.length) }, async () => {
      while (suivant < elements.length) await f(elements[suivant++]);
    }),
  );
}

/** Tout ce qu'affiche le document imprimable ; null si le dossier n'existe pas ou n'est pas à l'agence. Une photo illisible est omise. */
export async function lireDonneesImpression(agenceId: string, dossierId: string): Promise<DonneesImpression | null> {
  const [etat, agence] = await Promise.all([
    lireEtatDossier(agenceId, dossierId),
    prisma.agence.findUnique({ where: { id: agenceId }, select: { nom: true } }),
  ]);
  if (!etat || !agence) return null;

  // La photo de la dégradation (sortie) d'abord, deux au plus par ligne.
  const choisies = new Map(
    etat.lignes.map((l) => [l.id, [...l.photos].sort((a, b) => (a.role === b.role ? 0 : a.role === "SORTIE" ? -1 : 1)).slice(0, PHOTOS_PAR_LIGNE)]),
  );
  const ids = [...new Set([...choisies.values()].flat().map((p) => p.id))];
  const photos = await prisma.photo.findMany({ where: { id: { in: ids }, dossier: { agenceId, id: dossierId } }, select: { id: true, cle: true } });
  const sources = new Map<string, string | null>();
  await parLots(photos, LECTURES_SIMULTANEES, async (p) => void sources.set(p.id, await photoEnDataUri(p.cle)));

  const images: Record<string, ImageImpression[]> = {};
  for (const [ligneId, liste] of choisies) {
    const pretes = liste.flatMap((p) => {
      const src = sources.get(p.id);
      return src ? [{ role: p.role, src }] : [];
    });
    if (pretes.length > 0) images[ligneId] = pretes;
  }
  return { agenceNom: agence.nom, etat, images };
}
