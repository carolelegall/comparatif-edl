import { avecSession } from "@/src/auth/session";
import { patcherDossier, supprimerDossierApi } from "@/src/dossiers/api-dossier";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const PATCH = avecSession(async (s, req: Request, ctx: Ctx) => patcherDossier(s.agenceId, (await ctx.params).id, req));
export const DELETE = avecSession(async (s, _req: Request, ctx: Ctx) => supprimerDossierApi(s.agenceId, (await ctx.params).id));
