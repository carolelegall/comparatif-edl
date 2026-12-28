import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { lireBibliotheque } from "@/src/bibliotheque/edition";
import { EcranBibliotheque } from "@/src/ui/ecran-bibliotheque";
import { PageSimple } from "@/src/ui/page-simple";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bibliothèque de prix" };

export default async function PageBibliotheque() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  return (
    <PageSimple
      titre="Bibliothèque de prix"
      intro="Les prix utilisés par l'analyse pour vos dossiers. Cliquez sur un prix pour le remplacer par le vôtre ; le prix commun reste affiché et peut être rétabli. Les changements s'appliquent aux nouvelles analyses."
    >
      <EcranBibliotheque initial={await lireBibliotheque(session.agenceId)} mode="agence" />
    </PageSimple>
  );
}
