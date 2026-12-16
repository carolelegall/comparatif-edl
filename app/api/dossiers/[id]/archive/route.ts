import { avecSession } from "@/src/auth/session";
import { archiverApi } from "@/src/dossiers/api-dossier";

export const dynamic = "force-dynamic";

export const POST = avecSession(async (s, req: Request, ctx: { params: Promise<{ id: string }> }) =>
  archiverApi(s.agenceId, (await ctx.params).id, req),
);
