import { CSP_IMAGE } from "@/src/config/entetes-fichiers";
import type { NextRequest } from "next/server";
import { lireLogoImpression, signatureLogoValide } from "@/src/agence/logo-impression";

export const dynamic = "force-dynamic";

const introuvable = () => new Response(null, { status: 404 });

/** Logo d'une agence pour le document imprimable, sur adresse signée et de courte durée uniquement (jamais de session) ; sinon 404. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ agenceId: string }> }) {
  const { agenceId } = await ctx.params;
  const q = req.nextUrl.searchParams;
  const fichier = q.get("f");
  if (!fichier || !signatureLogoValide(agenceId, fichier, q.get("exp"), q.get("sig"))) return introuvable();
  const logo = await lireLogoImpression(agenceId, fichier);
  if (!logo) return introuvable();
  return new Response(new Uint8Array(logo.data), {
    headers: { "Content-Type": logo.mime, "Cache-Control": "private, max-age=1800", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": CSP_IMAGE },
  });
}
