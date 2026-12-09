import { prisma } from "@/src/db";
import { lireEtatDossier } from "@/src/dossiers/vue-serveur";
import type { EtatDossierVue } from "@/src/dossiers/vue";
import { ligneIdentite } from "@/src/agence/identite";
import { urlLogoImpression } from "@/src/agence/logo-impression";
import { urlPhotoImpression } from "./photo-impression";
import type { ImageImpression } from "@/src/ui/document-imputations";

const PHOTOS_PAR_LIGNE = 2;

export type DonneesImpression = {
  agenceNom: string;
  /** Adresse signée du logo (absente si l'agence n'en a pas). */
  logoSrc: string | null;
  /** Pied de page : éléments d'identité non vides, puis mentions complémentaires. */
  identite: { elements: string[]; mentions: string | null };
  etat: EtatDossierVue;
  images: Record<string, ImageImpression[]>;
};

/** Tout ce qu'affiche le document imprimable ; null si le dossier n'existe pas ou n'est pas à l'agence. Les photos sont des adresses signées (une photo illisible est retirée à l'impression). */
export async function lireDonneesImpression(agenceId: string, dossierId: string): Promise<DonneesImpression | null> {
  const [etat, agence] = await Promise.all([
    lireEtatDossier(agenceId, dossierId),
    prisma.agence.findUnique({ where: { id: agenceId } }),
  ]);
  if (!etat || !agence) return null;

  // La photo de la dégradation (sortie) d'abord, deux au plus par ligne.
  const choisies = new Map(
    etat.lignes.map((l) => [l.id, [...l.photos].sort((a, b) => (a.role === b.role ? 0 : a.role === "SORTIE" ? -1 : 1)).slice(0, PHOTOS_PAR_LIGNE)]),
  );
  const images: Record<string, ImageImpression[]> = {};
  for (const [ligneId, liste] of choisies) {
    if (liste.length > 0) images[ligneId] = liste.map((p) => ({ role: p.role, src: urlPhotoImpression(dossierId, p.id) }));
  }
  return {
    agenceNom: agence.nomCommercial || agence.nom,
    logoSrc: urlLogoImpression(agenceId, agence.logoCle),
    identite: ligneIdentite(agence),
    etat,
    images,
  };
}
