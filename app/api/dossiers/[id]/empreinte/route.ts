import { NextResponse } from "next/server";
import { avecSession } from "@/src/auth/session";
import { empreinteEtat, lireEtatDossier } from "@/src/dossiers/vue-serveur";

export const dynamic = "force-dynamic";

/** Empreinte de l'état du dossier : l'écran la compare à la sienne pour savoir s'il affiche une copie dépassée. */
export const GET = avecSession(async (session, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const etat = await lireEtatDossier(session.agenceId, (await ctx.params).id);
  const entetes = { "Cache-Control": "no-store" };
  if (!etat) return NextResponse.json({ erreur: "Dossier introuvable." }, { status: 404, headers: entetes });
  return NextResponse.json({ empreinte: empreinteEtat(etat) }, { headers: entetes });
});
