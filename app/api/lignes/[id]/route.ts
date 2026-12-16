import { avecSession } from "@/src/auth/session";
import { patcherLigne, supprimerLigneApi } from "@/src/dossiers/api-lignes";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const PATCH = avecSession(async (s, req: Request, ctx: Ctx) => patcherLigne(s.agenceId, (await ctx.params).id, req));
export const DELETE = avecSession(async (s, _req: Request, ctx: Ctx) => supprimerLigneApi(s.agenceId, (await ctx.params).id));
