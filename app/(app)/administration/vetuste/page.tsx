import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { lireCategories } from "@/src/bibliotheque/edition";
import { GrilleVetuste } from "@/src/ui/grille-vetuste";
import { Bloc, PageSimple } from "@/src/ui/page-simple";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Grille de vétusté" };

export default async function PageVetuste() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  if (!session.administrateur) notFound();
  return (
    <PageSimple titre="Grille de vétusté" intro="Commune à toutes les agences. Cliquez sur une valeur pour la modifier : elle s'applique aux nouvelles analyses (les dossiers existants ne changent pas).">
      <Bloc titre="Comment la vétusté est calculée">
        <p className="text-muted-foreground">
          Usure = (années d&apos;occupation − franchise) × usure par an, sans dépasser 100 % − part résiduelle. Un élément usagé à l&apos;entrée compte comme déjà à mi-vie ; en mauvais état à l&apos;entrée, il n&apos;est pas imputé.
        </p>
      </Bloc>
      <GrilleVetuste initial={await lireCategories()} />
    </PageSimple>
  );
}
