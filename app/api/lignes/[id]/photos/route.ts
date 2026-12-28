import { avecSession } from "@/src/auth/session";
import { choisirPhotosApi, importerPhotoApi, retirerPhotoApi } from "@/src/dossiers/api-lignes";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const POST = avecSession(async (s, req: Request, ctx: Ctx) => importerPhotoApi(s.agenceId, (await ctx.params).id, req));
export const PUT = avecSession(async (s, req: Request, ctx: Ctx) => choisirPhotosApi(s.agenceId, (await ctx.params).id, req));
export const DELETE = avecSession(async (s, req: Request, ctx: Ctx) => retirerPhotoApi(s.agenceId, (await ctx.params).id, req));
