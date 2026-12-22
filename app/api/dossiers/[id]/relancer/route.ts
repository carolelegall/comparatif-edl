import { NextResponse } from "next/server";
import { avecSession } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { DELAI_ANALYSE_PERIMEE_MS } from "@/src/domain/statuts";
import { demarrerAnalyse } from "@/src/taches/demarrer";
import { analysePermise, MSG_ESSAI_TERMINE } from "@/src/agence/essai";

export const dynamic = "force-dynamic";

export const POST = avecSession(async (session, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!(await analysePermise(session.agenceId, id))) return NextResponse.json({ erreur: MSG_ESSAI_TERMINE }, { status: 402 });
  // Atomique : seule une analyse en échec (ou interrompue depuis plus de DELAI_ANALYSE_PERIMEE_MS, voir src/taches/limites.ts) peut être relancée.
  const peremption = new Date(Date.now() - DELAI_ANALYSE_PERIMEE_MS);
  const { count } = await prisma.dossier.updateMany({
    where: {
      id,
      agenceId: session.agenceId,
      OR: [
        { analyse: "ECHEC" },
        { analyse: "EN_ATTENTE", analyseDemandeeLe: { lt: peremption } },
        { analyse: "EN_COURS", analyseDebutLe: null },
        { analyse: "EN_COURS", analyseDebutLe: { lt: peremption } },
      ],
    },
    data: { analyse: "EN_ATTENTE", erreurAnalyse: null, analyseEtape: null, analyseDebutLe: null, analyseDemandeeLe: new Date() },
  });
  if (count === 0) {
    const existe = await prisma.dossier.findFirst({ where: { id, agenceId: session.agenceId }, select: { id: true } });
    return existe
      ? NextResponse.json({ erreur: "L'analyse n'est pas en échec." }, { status: 409 })
      : NextResponse.json({ erreur: "Dossier introuvable." }, { status: 404 });
  }
  await demarrerAnalyse(id);
  return NextResponse.json({ ok: true });
});
