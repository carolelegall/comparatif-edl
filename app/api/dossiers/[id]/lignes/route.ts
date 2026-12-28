import { avecSession } from "@/src/auth/session";
import { ajouterLigneApi } from "@/src/dossiers/api-lignes";

export const dynamic = "force-dynamic";

export const POST = avecSession(async (s, req: Request, ctx: { params: Promise<{ id: string }> }) =>
  ajouterLigneApi(s.agenceId, (await ctx.params).id, req),
);
