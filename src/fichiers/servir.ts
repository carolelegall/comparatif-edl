import { cleMiniature, fabriquerMiniature } from "./miniature";
import { CSP_DOCUMENT, CSP_IMAGE } from "@/src/config/entetes-fichiers";
import { prisma } from "@/src/db";
import { FichierIntrouvable, stockage } from "@/src/stockage/stockage";

const nonTrouve = () => new Response(JSON.stringify({ erreur: "Fichier introuvable." }), { status: 404, headers: { "Content-Type": "application/json" } });

/**
 * Sert une Photo ou un Document. Invariant : toute Photo stockée est un JPEG (ré-encodée via versJpeg
 * à l'extraction comme à l'import), d'où le Content-Type fixe. Seul un fichier absent donne 404.
 */
// Uniquement si le dossier appartient à l'agence.
export async function servirFichier(agenceId: string, id: string, options: { miniature?: boolean } = {}): Promise<Response> {
  const entetes: Record<string, string> = {
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": CSP_IMAGE,
  };
  const doc = await prisma.document.findFirst({ where: { id, dossier: { agenceId } } });
  let cle: string;
  let photoServie = false;
  if (doc) {
    cle = doc.cle;
    entetes["Content-Type"] = doc.mime;
    entetes["Content-Security-Policy"] = CSP_DOCUMENT;
    entetes["Content-Disposition"] = `inline; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`;
  } else {
    const photo = await prisma.photo.findFirst({ where: { id, dossier: { agenceId } } });
    if (!photo) return nonTrouve();
    cle = photo.cle;
    photoServie = true;
    entetes["Content-Type"] = "image/jpeg";
  }
  if (options.miniature && photoServie) {
    // Miniature déjà fabriquée : l'original n'est même pas lu.
    const mini = await stockage().lire(cleMiniature(cle)).catch(() => null);
    if (mini) return new Response(new Uint8Array(mini), { status: 200, headers: entetes });
  }
  let data: Buffer;
  try {
    data = await stockage().lire(cle);
  } catch (e) {
    if (e instanceof FichierIntrouvable) return nonTrouve();
    console.error("Lecture du stockage impossible", e);
    throw e;
  }
  if (options.miniature && photoServie) data = await miniatureDe(cle, data);
  return new Response(new Uint8Array(data), { status: 200, headers: entetes });
}

/** Fabrique et conserve la miniature d'une photo antérieure ; image illisible ou trop grande : l'original est servi. */
async function miniatureDe(cle: string, original: Buffer): Promise<Buffer> {
  try {
    const mini = await fabriquerMiniature(original);
    await stockage().ecrire(cleMiniature(cle), mini, "image/jpeg").catch((e) => console.error("Écriture de la miniature impossible", e));
    return mini;
  } catch (e) {
    console.error("Miniature impossible, image d'origine servie", e);
    return original;
  }
}
