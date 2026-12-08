export const TAILLE_MAX_CORPS_OCTETS = 200 * 1024 * 1024;
export const MAX_FICHIERS_PAR_ZONE = 10;

export class CorpsTropGros extends Error {
  constructor() {
    super("Envoi trop volumineux");
    this.name = "CorpsTropGros";
  }
}

/**
 * Analyse le corps multipart au fil de l'eau : les octets sont comptés au passage (arrêt dès que la limite
 * est dépassée) et ne sont jamais recopiés dans un second tampon.
 */
export async function lireFormulaire(req: Request, limite = TAILLE_MAX_CORPS_OCTETS): Promise<FormData> {
  const annonce = Number(req.headers.get("content-length"));
  if (Number.isFinite(annonce) && annonce > limite) throw new CorpsTropGros();
  if (!req.body) throw new TypeError("Corps vide");
  let total = 0;
  let depasse = false;
  const compteur = new TransformStream<Uint8Array, Uint8Array>({
    transform(morceau, controleur) {
      total += morceau.byteLength;
      if (total > limite) {
        depasse = true;
        controleur.error(new CorpsTropGros());
        return;
      }
      controleur.enqueue(morceau);
    },
  });
  const type = req.headers.get("content-type") ?? "";
  try {
    return await new Response(req.body.pipeThrough(compteur), { headers: { "content-type": type } }).formData();
  } catch (e) {
    if (depasse) throw new CorpsTropGros();
    throw e;
  }
}
