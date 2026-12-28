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
  /** Nom donné par l'agence (null : l'adresse fait office de nom). */
  nom: string | null;
  nouvelleAdresse: string | null;
  /** « AAAA-MM-JJ » */
  dateEntree: string | null;
  dateSortie: string | null;
  depotCentimes: number | null;
  champsAVerifier: string[];
  avertissements: string[];
};

/** Point de sécurité repéré par l'IA (détecteur de fumée, prise arrachée…), affiché dans l'encadré du dossier. */
export type PointSecuriteVue = {
  /** « 0 », « 1 »… (point repéré par l'IA) ou « m-… » (point ajouté par l'agence). */
  cle: string;
  manuel: boolean;
  /** Catégorie choisie par l'agence (DAAF, Électricité…) ; null pour un point de l'IA. */
  categorie: string | null;
  /** Localisation. */
  piece: string;
  element: string;
  constat: string;
  commentaire: string;
  /** Constats rapides cochés par l'agence (« Absent », « Ne fonctionne pas »…), plusieurs possibles. */
  alterations: string[];
  /** Ligne du tableau créée à partir de ce point (null si aucune, ou si elle a été supprimée). */
  ligneId: string | null;
};

export type EtatDossierVue = {
  dossier: DossierVue;
  securite: PointSecuriteVue[];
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
