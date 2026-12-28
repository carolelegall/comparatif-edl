import { avecSession } from "@/src/auth/session";
import { supprimerDefinitivementApi } from "@/src/dossiers/api-dossier";

export const dynamic = "force-dynamic";

export const DELETE = avecSession(async (s, _req: Request, ctx: { params: Promise<{ id: string }> }) =>
  supprimerDefinitivementApi(s.agenceId, (await ctx.params).id),
);
