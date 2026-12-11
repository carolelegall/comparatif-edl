import { avecSession } from "@/src/auth/session";
import { restaurerApi } from "@/src/dossiers/api-dossier";

export const dynamic = "force-dynamic";

export const POST = avecSession(async (s, _req: Request, ctx: { params: Promise<{ id: string }> }) =>
  restaurerApi(s.agenceId, (await ctx.params).id),
);
