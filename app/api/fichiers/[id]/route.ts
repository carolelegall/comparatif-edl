import { NextRequest } from "next/server";
import { avecSession } from "@/src/auth/session";
import { servirFichier } from "@/src/fichiers/servir";

export const GET = avecSession(async (session, req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  return servirFichier(session.agenceId, id, { miniature: req.nextUrl.searchParams.get("taille") === "miniature" });
});
