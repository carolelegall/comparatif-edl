import { avecSession } from "@/src/auth/session";
import { basculerValidationApi } from "@/src/dossiers/api-dossier";

export const dynamic = "force-dynamic";

export const POST = avecSession(async (s, _req: Request, ctx: { params: Promise<{ id: string }> }) =>
  basculerValidationApi(s.agenceId, (await ctx.params).id),
);
