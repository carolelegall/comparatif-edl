import sharp from "sharp";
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
  };
  const doc = await prisma.document.findFirst({ where: { id, dossier: { agenceId } } });
  let cle: string;
  if (doc) {
    cle = doc.cle;
    entetes["Content-Type"] = doc.mime;
    entetes["Content-Disposition"] = `inline; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`;
  } else {
    const photo = await prisma.photo.findFirst({ where: { id, dossier: { agenceId } } });
    if (!photo) return nonTrouve();
    cle = photo.cle;
    entetes["Content-Type"] = "image/jpeg";
  }
  let data: Buffer;
  try {
    data = await stockage().lire(cle);
  } catch (e) {
    if (e instanceof FichierIntrouvable) return nonTrouve();
    console.error("Lecture du stockage impossible", e);
    throw e;
  }
  if (options.miniature && entetes["Content-Type"] === "image/jpeg") {
    // Aperçu léger pour les vignettes et les grilles (la photo d'origine reste inchangée en stockage).
    data = await sharp(data).rotate().resize({ width: 360, height: 360, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
  }
  return new Response(new Uint8Array(data), { status: 200, headers: entetes });
}
