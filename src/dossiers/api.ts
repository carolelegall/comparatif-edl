import { z } from "zod";
import { parserMontantCentimes, parserNombre } from "@/src/domain/nombres";
import { NonTrouve } from "./depot";

z.config(z.locales.fr()); // messages de validation par défaut en français

/** Requête refusée : statut HTTP et message destiné à l'utilisateur. */
export class ErreurRequete extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ErreurRequete";
  }
}

/** Corps JSON validé par le schéma (champs inconnus refusés par les `strictObject`) ; 400 sinon. */
export async function lireJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.output<T>> {
  let brut: unknown;
  try {
    brut = await req.json();
  } catch {
    throw new ErreurRequete(400, "Requête illisible.");
  }
  const r = schema.safeParse(brut);
  if (!r.success) {
    const issue = r.error.issues[0];
    const champ = issue.path.length ? ` (${issue.path.join(".")})` : "";
    const message = issue.code === "unrecognized_keys" ? "Champ non autorisé." : issue.message;
    throw new ErreurRequete(400, `${message}${issue.code === "custom" ? "" : champ}`);
  }
  return r.data;
}

/** Exécute le traitement et le met en réponse JSON ; 404 (ressource hors agence) et refus de saisie en JSON français. */
export async function repondre(traitement: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await traitement());
  } catch (e) {
    if (e instanceof NonTrouve) return Response.json({ erreur: e.message }, { status: 404 });
    if (e instanceof ErreurRequete) return Response.json({ erreur: e.message }, { status: e.status });
    throw e;
  }
}

/* Briques de schéma : saisies françaises converties en valeurs métier. */
const MONTANT_MAX_CENTIMES = 100_000_000; // 1 M€

export const montant = z
  .string({ error: "Montant invalide : saisissez un nombre, par exemple 12,50." })
  .transform((s) => parserMontantCentimes(s))
  .pipe(
    z
      .number({ error: "Montant invalide : saisissez un nombre, par exemple 12,50." })
      .int()
      .min(0, "Montant invalide : il doit être positif.")
      .max(MONTANT_MAX_CENTIMES, "Montant invalide : il est trop élevé."),
  );

export const nombre = (message: string) =>
  z
    .union([z.string(), z.number()], { error: message })
    .transform((v) => (typeof v === "number" ? (Number.isFinite(v) ? v : null) : parserNombre(v)))
    .pipe(z.number({ error: message }));

/** Texte libre : espaces retirés ; vide = absent (null). */
export const texteOptionnel = (max: number) =>
  z
    .string()
    .max(max, `Texte trop long (${max} caractères maximum).`)
    .transform((s) => s.trim() || null)
    .nullable();

export const texteObligatoire = (max: number) =>
  z.string().trim().min(1, "Ce champ est obligatoire.").max(max, `Texte trop long (${max} caractères maximum).`);
