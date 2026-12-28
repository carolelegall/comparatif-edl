import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { ErreurRequete } from "@/src/dossiers/api";
import { recevoirUnFichier } from "@/src/fichiers/recevoir-un-fichier";
import { stockage } from "@/src/stockage/stockage";

export const LOGO_TAILLE_MAX_OCTETS = 5 * 1024 * 1024;
export const MSG_LOGO_FORMAT = "Format non accepté : PNG ou JPEG uniquement.";
export const MSG_LOGO_TROP_GROS = "Logo trop volumineux (5 Mo maximum).";
const COTE_MAX = 800;
const PIXELS_MAX = 50_000_000;

/** Suppression au mieux : un échec est journalisé (clé seulement), jamais bloquant. */
async function supprimerAncien(cle: string): Promise<void> {
  try {
    await stockage().supprimer(cle);
  } catch (e) {
    console.error("Ancien logo non supprimé", cle, e instanceof Error ? e.message : e);
  }
}

const cleLogo = (agenceId: string, uuid: string, ext: string) => `agences/${agenceId}/logo/${uuid}.${ext}`;

/** Ré-encode le logo : PNG reste PNG (transparence), JPEG reste JPEG ; 800 px au plus, jamais agrandi. */
async function reencoder(data: Buffer, mime: "image/png" | "image/jpeg"): Promise<Buffer> {
  try {
    const base = sharp(data, { limitInputPixels: PIXELS_MAX })
      .rotate()
      .resize({ width: COTE_MAX, height: COTE_MAX, fit: "inside", withoutEnlargement: true });
    return await (mime === "image/png" ? base.png() : base.jpeg({ quality: 90 })).toBuffer();
  } catch {
    throw new ErreurRequete(400, "Image illisible : choisissez un autre fichier PNG ou JPEG.");
  }
}

/** Enregistre le logo envoyé (champ « fichier ») et supprime l'ancien fichier. Renvoie la nouvelle clé. */
export async function enregistrerLogo(agenceId: string, req: Request): Promise<string> {
  if (Number(req.headers.get("content-length")) > LOGO_TAILLE_MAX_OCTETS + 1024 * 1024) throw new ErreurRequete(413, MSG_LOGO_TROP_GROS);
  const { data, mime } = await recevoirUnFichier(req, ["image/png", "image/jpeg"], MSG_LOGO_FORMAT);
  if (data.length > LOGO_TAILLE_MAX_OCTETS) throw new ErreurRequete(413, MSG_LOGO_TROP_GROS);
  const type = mime as "image/png" | "image/jpeg";
  const image = await reencoder(data, type);
  const cle = cleLogo(agenceId, randomUUID(), type === "image/png" ? "png" : "jpg");
  await stockage().ecrire(cle, image, type);
  const avant = await prisma.agence.findUniqueOrThrow({ where: { id: agenceId }, select: { logoCle: true } });
  await prisma.agence.update({ where: { id: agenceId }, data: { logoCle: cle, logoMime: type } });
  if (avant.logoCle) await supprimerAncien(avant.logoCle);
  return cle;
}

export async function retirerLogo(agenceId: string): Promise<void> {
  const a = await prisma.agence.findUniqueOrThrow({ where: { id: agenceId }, select: { logoCle: true } });
  await prisma.agence.update({ where: { id: agenceId }, data: { logoCle: null, logoMime: null } });
  if (a.logoCle) await supprimerAncien(a.logoCle);
}

/** Logo courant de l'agence ; null s'il n'y en a pas ou si le fichier est absent du stockage. */
export async function lireLogo(agenceId: string): Promise<{ data: Buffer; mime: string } | null> {
  const a = await prisma.agence.findUnique({ where: { id: agenceId }, select: { logoCle: true, logoMime: true } });
  if (!a?.logoCle || !a.logoMime) return null;
  try {
    return { data: await stockage().lire(a.logoCle), mime: a.logoMime };
  } catch (e) {
    console.error("Logo illisible", a.logoCle, e instanceof Error ? e.message : e);
    return null;
  }
}
