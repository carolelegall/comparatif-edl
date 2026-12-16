import type { DetailMenage } from "@/src/domain/menage";
import type { DetailDetartrage } from "@/src/domain/detartrage";
import type { Etat, OrigineLigne, Statut } from "@prisma/client";

/** Données du dossier telles que l'écran les manipule (sérialisables : aucune Date, aucun type Prisma d'exécution). */

export type RolePhoto = "ENTREE" | "SORTIE";
export type PhotoVue = { id: string; role: RolePhoto; importee: boolean };

export type LigneVue = {
  id: string;
  piece: string;
  ordrePiece: number;
  ordre: number;
  element: string;
  etatEntree: Etat;
  obsEntree: string | null;
  etatSortie: Etat;
  obsSortie: string | null;
  travaux: string;
  domaine: string;
  categorieCode: string;
  pctLocataire: number | null;
  pctModifie: boolean;
  quantite: number;
  unite: string;
  prixUnitaireCentimes: number | null;
  surDevis: boolean;
  montantDevisCentimes: number | null;
  devisDocumentId: string | null;
  devisNom: string | null;
  origine: OrigineLigne;
  aVerifier: boolean;
  /** Ligne de ménage : détail par pièce et par élément (null pour les autres lignes). */
  detailMenage: DetailMenage | null;
  detailDetartrage: DetailDetartrage | null;
  photos: PhotoVue[];
};

export type RetenueVue = { id: string; libelle: string; montantCentimes: number };

export type DossierVue = {
  id: string;
  statut: Statut;
  adresseLogement: string | null;
  locataireNom: string | null;
  proprietaireNom: string | null;
  nouvelleAdresse: string | null;
  /** « AAAA-MM-JJ » */
  dateEntree: string | null;
  dateSortie: string | null;
  depotCentimes: number | null;
  champsAVerifier: string[];
  avertissements: string[];
};

export type EtatDossierVue = {
  dossier: DossierVue;
  lignes: LigneVue[];
  retenues: RetenueVue[];
  /** Toutes les photos du dossier (extraites des EDL et importées), pour « Choisir dans les EDL ». */
  photos: PhotoVue[];
};

export const ETATS: readonly Etat[] = ["NF", "BE", "EU", "ME", "NC"];
export const LIBELLES_ETAT: Record<Etat, string> = {
  NF: "Neuf",
  BE: "Bon état",
  EU: "Usure normale",
  ME: "Mauvais état",
  NC: "Non constaté",
};
