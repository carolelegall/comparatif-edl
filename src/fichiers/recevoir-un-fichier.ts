import { ErreurRequete } from "@/src/dossiers/api";
import { TAILLE_MAX_OCTETS, typeDepuisSignature, type MimeAccepte } from "./verifier";

export const MSG_FICHIER_TROP_GROS = "Fichier trop volumineux (plus de 50 Mo).";
const MARGE_MULTIPART_OCTETS = 1024 * 1024;

/**
 * Reçoit UN fichier (champ « fichier » d'un envoi multipart), de 50 Mo au plus. Le type est reconnu d'après
 * les octets (jamais l'extension) et doit faire partie de `acceptes`, sinon 400 avec `messageFormat`.
 */
export async function recevoirUnFichier(
  req: Request,
  acceptes: readonly MimeAccepte[],
  messageFormat: string,
): Promise<{ data: Buffer; nom: string; mime: MimeAccepte }> {
  if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    throw new ErreurRequete(400, "Envoi illisible.");
  }
  const annonce = Number(req.headers.get("content-length"));
  if (annonce > TAILLE_MAX_OCTETS + MARGE_MULTIPART_OCTETS) throw new ErreurRequete(413, MSG_FICHIER_TROP_GROS);
  let corps: FormData;
  try {
    corps = await req.formData();
  } catch {
    throw new ErreurRequete(400, "Envoi illisible.");
  }
  const entrees = [...corps.entries()];
  const fichier = entrees.length === 1 && entrees[0][0] === "fichier" ? entrees[0][1] : null;
  if (!(fichier instanceof File)) throw new ErreurRequete(400, "Envoyez un seul fichier.");
  if (fichier.size > TAILLE_MAX_OCTETS) throw new ErreurRequete(413, MSG_FICHIER_TROP_GROS);
  const data = Buffer.from(await fichier.arrayBuffer());
  const mime = typeDepuisSignature(data);
  if (!mime || !acceptes.includes(mime)) throw new ErreurRequete(400, messageFormat);
  return { data, nom: fichier.name || "fichier", mime };
}
