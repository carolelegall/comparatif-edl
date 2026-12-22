import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { majDossier } from "@/src/dossiers/depot";
import { empreinteEtat, lireEtatDossier } from "@/src/dossiers/vue-serveur";
import { prisma } from "@/src/db";
import { postesAgence } from "@/src/bibliotheque/postes";
import { etatAnalyseEffectif, statutApresOuverture } from "@/src/domain/statuts";
import { EcranDossier } from "@/src/ui/ecran-dossier";
import { ProgressionAnalyse } from "@/src/ui/progression-analyse";

/** Titre de l'onglet (et nom proposé par « Enregistrer en PDF » du navigateur) : nom du dossier ou adresse. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const session = await sessionCourante();
  if (!session) return {};
  const d = await prisma.dossier.findFirst({ where: { id: (await params).id, agenceId: session.agenceId }, select: { nom: true, adresseLogement: true } });
  return { title: d?.nom ?? d?.adresseLogement ?? "Dossier" };
}

export default async function PageDossier({ params }: { params: Promise<{ id: string }> }) {
  const session = await sessionCourante(); // déjà garanti par le layout
  if (!session) return null;
  const { id } = await params;
  const brut = await prisma.dossier.findFirst({
    where: { id, agenceId: session.agenceId },
    select: { statut: true, analyse: true, erreurAnalyse: true, analyseDebutLe: true, analyseDemandeeLe: true, supprimeLe: true },
  });
  if (!brut || brut.supprimeLe) notFound(); // dans la corbeille : à restaurer d'abord
  if (etatAnalyseEffectif(brut).analyse !== "TERMINEE") return <ProgressionAnalyse dossierId={id} />;

  // À l'ouverture d'un dossier analysé, « à traiter » passe « en cours » (enregistré côté serveur).
  const statut = statutApresOuverture(brut.statut, brut.analyse);
  if (statut !== brut.statut) await majDossier(session.agenceId, id, { statut });

  const etat = await lireEtatDossier(session.agenceId, id);
  if (!etat) notFound();
  // La clé change dès que les données changent : un écran affiché depuis une copie ancienne (bouton « retour » du
  // navigateur) est remplacé par l'état à jour quand l'écran relit le serveur à son ouverture.
  const cle = empreinteEtat(etat);
  // Postes de la bibliothèque de l'agence, pour ajouter une ligne à partir d'un poste.
  const postes = (await postesAgence(session.agenceId))
    .map((p) => ({ id: p.id, libelle: p.libelle, domaine: p.domaine }))
    .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
  return <EcranDossier key={cle} initial={etat} empreinte={cle} postes={postes} />;
}
