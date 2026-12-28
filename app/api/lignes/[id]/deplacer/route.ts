import { avecSession } from "@/src/auth/session";
import { deplacerLigneApi } from "@/src/dossiers/api-lignes";

export const dynamic = "force-dynamic";

export const POST = avecSession(async (session, req: Request, ctx: { params: Promise<{ id: string }> }) =>
  deplacerLigneApi(session.agenceId, (await ctx.params).id, req));
