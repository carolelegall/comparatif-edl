import { avecSession } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { NonTrouve } from "@/src/dossiers/depot";
import { contentDispositionPdf, nomFichierPdf } from "@/src/export/nom-fichier";
import { messageSansJeton } from "@/src/export/erreurs";
import { ErreurAnnulee, ErreurIndisponible, genererPdf } from "@/src/export/pdf";

export const dynamic = "force-dynamic";

export const GET = avecSession(async (s, req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  try {
    const dossier = await prisma.dossier.findFirst({ where: { id, agenceId: s.agenceId }, select: { adresseLogement: true, nom: true } });
    if (!dossier) throw new NonTrouve("Dossier introuvable");
    const document = new URL(req.url).searchParams.get("document") === "securite" ? "securite" : "imputations";
    const pdf = await genererPdf(s.agenceId, id, req.signal, document);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDispositionPdf(nomFichierPdf(dossier.nom ?? dossier.adresseLogement, new Date(), document === "securite" ? "Proprietaire" : "Chiffrage")),
        "Content-Length": String(pdf.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof NonTrouve) return Response.json({ erreur: "Dossier introuvable." }, { status: 404 });
    if (e instanceof ErreurIndisponible) return Response.json({ erreur: e.message }, { status: 503, headers: { "Retry-After": "10" } });
    if (e instanceof ErreurAnnulee) return new Response(null, { status: 499 }); // le client est parti
    console.error("Génération du PDF impossible :", messageSansJeton(e)); // jamais l'erreur brute : elle cite l'URL, donc le jeton

    return Response.json({ erreur: "Le PDF n'a pas pu être généré. Réessayez dans un instant." }, { status: 500 });
  }
});
