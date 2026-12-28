import { timingSafeEqual } from "node:crypto";
import sharp from "sharp";
import { signer } from "@/src/auth/jetons";
import { prisma } from "@/src/db";
import { stockage } from "@/src/stockage/stockage";

const COTE_IMPRESSION = 1000; // px : net à l'impression, sans alourdir le PDF
const PIXELS_MAX = 100_000_000;
const VALIDITE_MS = 30 * 60_000;

const aSigner = (dossierId: string, photoId: string, exp: number) => `photo-impression|${dossierId}|${photoId}|${exp}`;

/**
 * Adresse signée (30 min) d'une photo du document imprimable. Le navigateur sans tête n'a pas de session : la
 * signature, émise seulement après vérification de l'agence, tient lieu d'autorisation pour cette photo seule.
 * Les photos ne sont pas incorporées à la page (elles seraient envoyées deux fois : HTML + flux RSC).
 */
export function urlPhotoImpression(dossierId: string, photoId: string, maintenant = Date.now()): string {
  const exp = maintenant + VALIDITE_MS;
  const sig = signer(aSigner(dossierId, photoId, exp));
  return `/dossiers/${encodeURIComponent(dossierId)}/imprimer/photo/${encodeURIComponent(photoId)}?exp=${exp}&sig=${sig}`;
}

export function signaturePhotoValide(dossierId: string, photoId: string, exp: string | null, sig: string | null, maintenant = Date.now()): boolean {
  if (!exp || !sig || !/^\d{10,16}$/.test(exp) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Number(exp) < maintenant) return false;
  const attendue = Buffer.from(signer(aSigner(dossierId, photoId, Number(exp))), "hex");
  return timingSafeEqual(attendue, Buffer.from(sig, "hex"));
}

/** Photo du dossier en JPEG q85 de 1000 px au plus ; null si la photo n'existe pas, est absente du stockage ou illisible. */
export async function lirePhotoImpression(dossierId: string, photoId: string): Promise<Buffer | null> {
  const photo = await prisma.photo.findFirst({ where: { id: photoId, dossierId }, select: { cle: true } });
  if (!photo) return null;
  try {
    return await sharp(await stockage().lire(photo.cle), { limitInputPixels: PIXELS_MAX })
      .rotate()
      .resize({ width: COTE_IMPRESSION, height: COTE_IMPRESSION, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch (e) {
    console.error("Photo ignorée à l'impression", photo.cle, e instanceof Error ? e.message : e);
    return null;
  }
}
