import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { lireBibliotheque } from "@/src/bibliotheque/edition";
import { EcranBibliotheque } from "@/src/ui/ecran-bibliotheque";
import { PageSimple } from "@/src/ui/page-simple";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bibliothèque commune" };

export default async function PageBibliothequeCommune() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  if (!session.administrateur) notFound();
  return (
    <PageSimple
      titre="Bibliothèque commune"
      intro="Les prix de base de toutes les agences (une agence qui a fixé son propre prix le garde). Un poste modifié ici n'est plus jamais remplacé par une mise à jour."
    >
      <EcranBibliotheque initial={await lireBibliotheque(session.agenceId)} mode="commune" />
    </PageSimple>
  );
}
