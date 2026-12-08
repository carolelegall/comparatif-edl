import { NextResponse } from "next/server";
import { avecSession } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { DELAI_ANALYSE_PERIMEE_MS } from "@/src/domain/statuts";
import { planifierAnalyse } from "@/src/taches/file";

export const dynamic = "force-dynamic";

export const POST = avecSession(async (session, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  // Atomique : seule une analyse en échec (ou interrompue depuis plus de 15 min) peut être relancée.
  const { count } = await prisma.dossier.updateMany({
    where: {
      id,
      agenceId: session.agenceId,
      OR: [
        { analyse: "ECHEC" },
        { analyse: "EN_COURS", analyseDebutLe: null },
        { analyse: "EN_COURS", analyseDebutLe: { lt: new Date(Date.now() - DELAI_ANALYSE_PERIMEE_MS) } },
      ],
    },
    data: { analyse: "EN_ATTENTE", erreurAnalyse: null, analyseEtape: null, analyseDebutLe: null },
  });
  if (count === 0) {
    const existe = await prisma.dossier.findFirst({ where: { id, agenceId: session.agenceId }, select: { id: true } });
    return existe
      ? NextResponse.json({ erreur: "L'analyse n'est pas en échec." }, { status: 409 })
      : NextResponse.json({ erreur: "Dossier introuvable." }, { status: 404 });
  }
  await planifierAnalyse(id);
  return NextResponse.json({ ok: true });
});
