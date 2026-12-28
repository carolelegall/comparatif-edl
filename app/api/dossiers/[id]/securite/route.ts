import { avecSession } from "@/src/auth/session";
import { securiteApi } from "@/src/dossiers/securite";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Points de sécurité du dossier : { action: "creer" | "modifier" | "supprimer" | "ajouterAuTableau", … }. */
export const POST = avecSession(async (s, req: Request, ctx: Ctx) => securiteApi(s.agenceId, (await ctx.params).id, req));
