export const TAILLE_MAX_CORPS_OCTETS = 200 * 1024 * 1024;
export const MAX_FICHIERS_PAR_ZONE = 10;

export class CorpsTropGros extends Error {
  constructor() {
    super("Envoi trop volumineux");
    this.name = "CorpsTropGros";
  }
}

/** Lit le corps en comptant les octets (abandonne dès que la limite est dépassée) puis l'analyse en multipart. */
export async function lireFormulaire(req: Request, limite = TAILLE_MAX_CORPS_OCTETS): Promise<FormData> {
  const annonce = Number(req.headers.get("content-length"));
  if (Number.isFinite(annonce) && annonce > limite) throw new CorpsTropGros();
  if (!req.body) throw new TypeError("Corps vide");
  const morceaux: Uint8Array[] = [];
  let total = 0;
  const lecteur = req.body.getReader();
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      await lecteur.cancel().catch(() => {});
      throw new CorpsTropGros();
    }
    morceaux.push(value);
  }
  const type = req.headers.get("content-type") ?? "";
  return new Response(Buffer.concat(morceaux), { headers: { "content-type": type } }).formData();
}
