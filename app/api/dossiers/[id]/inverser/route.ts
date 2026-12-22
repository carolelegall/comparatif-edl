import { NextResponse } from "next/server";
import { avecSession } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { demarrerAnalyse } from "@/src/taches/demarrer";
import { analysePermise, MSG_ESSAI_TERMINE } from "@/src/agence/essai";

export const dynamic = "force-dynamic";

/** Dossier en échec : l'entrée devient la sortie et inversement, puis l'analyse est relancée. */
export const POST = avecSession(async (session, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!(await analysePermise(session.agenceId, id))) return NextResponse.json({ erreur: MSG_ESSAI_TERMINE }, { status: 402 });
  const fait = await prisma.$transaction(async (tx) => {
    const { count } = await tx.dossier.updateMany({
      where: { id, agenceId: session.agenceId, analyse: "ECHEC" },
      data: { analyse: "EN_ATTENTE", erreurAnalyse: null, analyseEtape: null, analyseDebutLe: null, analyseDemandeeLe: new Date() },
    });
    if (count === 0) return false;
    const docs = await tx.document.findMany({ where: { dossierId: id, type: { in: ["ENTREE", "SORTIE"] } }, select: { id: true, type: true } });
    for (const d of docs) await tx.document.update({ where: { id: d.id }, data: { type: d.type === "ENTREE" ? "SORTIE" : "ENTREE" } });
    return true;
  });
  if (!fait) {
    const existe = await prisma.dossier.findFirst({ where: { id, agenceId: session.agenceId }, select: { id: true } });
    return existe
      ? NextResponse.json({ erreur: "L'analyse n'est pas en échec." }, { status: 409 })
      : NextResponse.json({ erreur: "Dossier introuvable." }, { status: 404 });
  }
  await demarrerAnalyse(id);
  return NextResponse.json({ ok: true });
});
