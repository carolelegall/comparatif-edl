import { avecSession } from "@/src/auth/session";
import { ajouterRetenueApi, supprimerRetenueApi } from "@/src/dossiers/api-dossier";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const POST = avecSession(async (s, req: Request, ctx: Ctx) => ajouterRetenueApi(s.agenceId, (await ctx.params).id, req));
export const DELETE = avecSession(async (s, req: Request, ctx: Ctx) => supprimerRetenueApi(s.agenceId, (await ctx.params).id, req));
