import { NextResponse } from "next/server";
import { avecSession } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { etatAnalyseEffectif } from "@/src/domain/statuts";

export const dynamic = "force-dynamic";

export const GET = avecSession(async (session, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const d = await prisma.dossier.findFirst({
    where: { id, agenceId: session.agenceId },
    select: { analyse: true, erreurAnalyse: true, analyseDebutLe: true, analyseDemandeeLe: true, analyseEtape: true },
  });
  const entetes = { "Cache-Control": "no-store" };
  if (!d) return NextResponse.json({ erreur: "Dossier introuvable." }, { status: 404, headers: entetes });
  const { analyse, erreurAnalyse } = etatAnalyseEffectif(d);
  return NextResponse.json(
    { etat: analyse, etape: analyse === "EN_COURS" ? d.analyseEtape : null, erreur: erreurAnalyse },
    { headers: entetes },
  );
});
