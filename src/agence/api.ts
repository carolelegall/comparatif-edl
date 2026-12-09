import { CSP_IMAGE } from "@/src/config/entetes-fichiers";
import { ErreurRequete, repondre } from "@/src/dossiers/api";
import { ErreurIdentite, lireCorpsIdentite, lireIdentite, modifierIdentite } from "./identite";
import { enregistrerLogo, lireLogo, retirerLogo } from "./logo";

/** Identité telle que l'écran la lit : `logo` est le nom du fichier courant (change à chaque remplacement), ou null. */
async function vue(agenceId: string) {
  const { logoCle, ...reste } = (await lireIdentite(agenceId))!;
  return { ...reste, logo: logoCle ? logoCle.split("/").pop()! : null };
}

export const lireIdentiteApi = (agenceId: string) => repondre(() => vue(agenceId));

export async function modifierIdentiteApi(agenceId: string, req: Request): Promise<Response> {
  try {
    const donnees = await lireCorpsIdentite(req);
    await modifierIdentite(agenceId, donnees);
    return Response.json(await vue(agenceId));
  } catch (e) {
    if (e instanceof ErreurIdentite) return Response.json({ erreur: e.message, erreurs: e.erreurs }, { status: 400 });
    if (e instanceof ErreurRequete) return Response.json({ erreur: e.message }, { status: e.status });
    throw e;
  }
}

export const envoyerLogoApi = (agenceId: string, req: Request) =>
  repondre(async () => {
    await enregistrerLogo(agenceId, req);
    return vue(agenceId);
  });

export const retirerLogoApi = (agenceId: string) =>
  repondre(async () => {
    await retirerLogo(agenceId);
    return vue(agenceId);
  });

/** Logo de l'agence de la session, pour l'aperçu de l'écran de paramètres. */
export async function lireLogoApi(agenceId: string): Promise<Response> {
  const logo = await lireLogo(agenceId);
  if (!logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(logo.data), {
    headers: { "Content-Type": logo.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": CSP_IMAGE },
  });
}
