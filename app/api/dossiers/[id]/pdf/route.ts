import { avecSession } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { NonTrouve } from "@/src/dossiers/depot";
import { contentDispositionPdf, nomFichierPdf } from "@/src/export/nom-fichier";
import { genererPdf } from "@/src/export/pdf";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = avecSession(async (s, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  try {
    const dossier = await prisma.dossier.findFirst({ where: { id, agenceId: s.agenceId }, select: { adresseLogement: true } });
    if (!dossier) throw new NonTrouve("Dossier introuvable");
    const pdf = await genererPdf(s.agenceId, id);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDispositionPdf(nomFichierPdf(dossier.adresseLogement)),
        "Content-Length": String(pdf.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof NonTrouve) return Response.json({ erreur: "Dossier introuvable." }, { status: 404 });
    console.error("Génération du PDF impossible", e);
    return Response.json({ erreur: "Le PDF n'a pas pu être généré. Réessayez dans un instant." }, { status: 500 });
  }
});
