import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { lireGrilleAgence } from "@/src/bibliotheque/vetuste-agence";
import { GrilleVetuste } from "@/src/ui/grille-vetuste";
import { Bloc, PageSimple } from "@/src/ui/page-simple";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Grille de vétusté" };

export default async function PageVetusteAgence() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  return (
    <PageSimple
      titre="Grille de vétusté"
      intro="La grille utilisée pour vos dossiers. Cliquez sur une valeur pour la remplacer par la vôtre ; la valeur commune reste affichée et peut être rétablie. Les changements s'appliquent aux nouvelles analyses."
    >
      <Bloc titre="Comment la vétusté est calculée">
        <p className="text-muted-foreground">
          Usure = (années d&apos;occupation − franchise) × usure par an, sans dépasser 100 % − part résiduelle. Un élément usagé à l&apos;entrée compte comme déjà à mi-vie ; en mauvais état à l&apos;entrée, il n&apos;est pas imputé.
        </p>
      </Bloc>
      <GrilleVetuste initial={await lireGrilleAgence(session.agenceId)} mode="agence" />
    </PageSimple>
  );
}
