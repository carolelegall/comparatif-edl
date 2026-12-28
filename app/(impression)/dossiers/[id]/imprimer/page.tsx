import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { sessionCourante } from "@/src/auth/session";
import { lireDonneesImpression } from "@/src/export/donnees-impression";
import { consommerJetonImpression } from "@/src/export/jeton-impression";
import { formaterDate } from "@/src/ui/dates";
import { DeclencheurImpression } from "@/src/ui/declencheur-impression";
import { DocumentImputations } from "@/src/ui/document-imputations";
import { DocumentSecurite } from "@/src/ui/document-securite";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ jeton?: string | string[]; imprimer?: string | string[]; document?: string | string[] }>;
};

/**
 * Accès : session d'une agence propriétaire du dossier, ou jeton interne à usage unique (génération du PDF par le
 * navigateur sans tête). Un jeton présent est le seul sésame accepté : invalide, il ne retombe pas sur la session.
 * `cache` : metadata et page partagent un seul calcul par requête (le jeton ne peut être consommé qu'une fois).
 */
const charger = cache(async (id: string, jeton: string | string[] | undefined) => {
  let agenceId: string | null = null;
  if (jeton !== undefined) {
    if (typeof jeton === "string") agenceId = (await consommerJetonImpression(jeton, id))?.agenceId ?? null;
  } else {
    agenceId = (await sessionCourante())?.agenceId ?? null;
  }
  return agenceId ? lireDonneesImpression(agenceId, id) : null;
});

/** Titre du document : proposé comme nom de fichier par « Enregistrer au format PDF » et repris dans les métadonnées du PDF. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { jeton, document } = await searchParams;
  const donnees = await charger((await params).id, jeton);
  return { title: `${document === "securite" ? "Document propriétaire" : "Chiffrage estimatif"} – ${donnees?.etat.dossier.nom ?? donnees?.etat.dossier.adresseLogement ?? "dossier"}` };
}

/** Page d'impression d'un dossier ; 404 pour un jeton invalide ou un dossier d'une autre agence, sans rien révéler de l'existence du dossier. */
export default async function PageImpression({ params, searchParams }: Props) {
  const { imprimer, jeton, document } = await searchParams;
  // Sans jeton ni session valable (session fermée ailleurs, par exemple) : retour à la connexion plutôt qu'un 404.
  if (jeton === undefined && !(await sessionCourante())) redirect("/connexion?raison=session");
  const donnees = await charger((await params).id, jeton);
  if (!donnees) notFound();

  return (
    <>
      <DeclencheurImpression automatique={imprimer === "1"} />
      <div className="feuille">
        {document === "securite" ? (
          <DocumentSecurite agenceNom={donnees.agenceNom} logoSrc={donnees.logoSrc} identite={donnees.identite} etat={donnees.etat} editeLe={formaterDate(new Date())} />
        ) : (
          <DocumentImputations agenceNom={donnees.agenceNom} logoSrc={donnees.logoSrc} identite={donnees.identite} etat={donnees.etat} images={donnees.images} editeLe={formaterDate(new Date())} />
        )}
      </div>
    </>
  );
}
