import { notFound } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { lireDonneesImpression } from "@/src/export/donnees-impression";
import { consommerJetonImpression } from "@/src/export/jeton-impression";
import { nomFichierPdf } from "@/src/export/nom-fichier";
import { formaterDate } from "@/src/ui/dates";
import { DeclencheurImpression } from "@/src/ui/declencheur-impression";
import { DocumentImputations } from "@/src/ui/document-imputations";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ jeton?: string | string[]; imprimer?: string | string[] }>;
};

/**
 * Page d'impression d'un dossier. Accès : session d'une agence propriétaire du dossier, ou jeton interne à usage
 * unique (génération du PDF par le navigateur sans tête). Sinon 404, sans rien révéler de l'existence du dossier.
 */
export default async function PageImpression({ params, searchParams }: Props) {
  const { id } = await params;
  const { jeton, imprimer } = await searchParams;

  let agenceId: string | null = null;
  if (jeton !== undefined) {
    // Un jeton présent est le seul sésame accepté : invalide, il ne retombe pas sur la session.
    if (typeof jeton === "string") agenceId = (await consommerJetonImpression(jeton, id))?.agenceId ?? null;
  } else {
    agenceId = (await sessionCourante())?.agenceId ?? null;
  }
  if (!agenceId) notFound();

  const donnees = await lireDonneesImpression(agenceId, id);
  if (!donnees) notFound();

  return (
    <>
      <title>{nomFichierPdf(donnees.etat.dossier.adresseLogement).replace(/\.pdf$/, "")}</title>
      <DeclencheurImpression automatique={imprimer === "1"} />
      <div className="feuille">
        <DocumentImputations agenceNom={donnees.agenceNom} etat={donnees.etat} images={donnees.images} editeLe={formaterDate(new Date())} />
      </div>
    </>
  );
}
