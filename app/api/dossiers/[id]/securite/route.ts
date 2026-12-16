import { avecSession } from "@/src/auth/session";
import { ajouterPointApi, commenterPointApi } from "@/src/dossiers/securite";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** PATCH : commentaire et constats cochés d'un point de sécurité ; POST : ajouter le point au tableau des imputations. */
export const PATCH = avecSession(async (s, req: Request, ctx: Ctx) => commenterPointApi(s.agenceId, (await ctx.params).id, req));
export const POST = avecSession(async (s, req: Request, ctx: Ctx) => ajouterPointApi(s.agenceId, (await ctx.params).id, req));
