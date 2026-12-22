import { Prisma, type Analyse, type Etat, type OrigineLigne, type Statut } from "@prisma/client";
import { prisma } from "@/src/db";
import type { DetailMenage } from "@/src/domain/menage";
import type { DetailDetartrage } from "@/src/domain/detartrage";

/** La ressource n'existe pas ou n'appartient pas à l'agence (réponse 404). */
export class NonTrouve extends Error {
  constructor(message = "Ressource introuvable") {
    super(message);
    this.name = "NonTrouve";
  }
}

async function exigerDossier(agenceId: string, id: string) {
  const d = await prisma.dossier.findFirst({ where: { id, agenceId }, select: { id: true } });
  if (!d) throw new NonTrouve("Dossier introuvable");
}

/** Copie uniquement les champs autorisés (liste blanche à l'exécution, pas seulement au typage). */
function choisir<T extends object>(source: object, champs: readonly string[]): T {
  const src = source as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const c of champs) if (src[c] !== undefined) out[c] = src[c];
  return out as T;
}

type Json = Prisma.InputJsonValue;
type JsonNullable = Json | typeof Prisma.JsonNull;

export type DonneesDossier = {
  statut?: Statut;
  analyse?: Analyse;
  erreurAnalyse?: string | null;
  avertissements?: Json;
  adresseLogement?: string | null;
  locataireNom?: string | null;
  proprietaireNom?: string | null;
  nom?: string | null;
  nouvelleAdresse?: string | null;
  dateEntree?: Date | null;
  dateSortie?: Date | null;
  depotCentimes?: number | null;
  champsAVerifier?: Json;
  resultatIA?: JsonNullable;
  analyseTermineeLe?: Date | null;
  analyseDemandeeLe?: Date | null;
};
const CHAMPS_DOSSIER = [
  "statut", "analyse", "erreurAnalyse", "avertissements", "adresseLogement", "locataireNom", "proprietaireNom", "nom",
  "nouvelleAdresse", "dateEntree", "dateSortie", "depotCentimes", "champsAVerifier", "resultatIA",
  "analyseTermineeLe", "analyseDemandeeLe",
] as const;

export type DonneesLigne = {
  piece?: string;
  ordrePiece?: number;
  ordre?: number;
  element?: string;
  etatEntree?: Etat;
  obsEntree?: string | null;
  etatSortie?: Etat;
  obsSortie?: string | null;
  travaux?: string;
  domaine?: string;
  categorieId?: string;
  pctLocataire?: number | null;
  pctModifie?: boolean;
  quantite?: number;
  unite?: string;
  prixUnitaireCentimes?: number | null;
  surDevis?: boolean;
  montantDevisCentimes?: number | null;
  devisDocumentId?: string | null;
  origine?: OrigineLigne;
  posteId?: string | null;
  aVerifier?: boolean;
  detailMenage?: DetailMenage;
  detailDetartrage?: DetailDetartrage;
};
export type NouvelleLigne = Required<
  Pick<
    DonneesLigne,
    | "piece" | "ordrePiece" | "ordre" | "element" | "etatEntree" | "etatSortie" | "travaux"
    | "domaine" | "categorieId" | "quantite" | "unite" | "origine"
  >
> &
  DonneesLigne;
const CHAMPS_LIGNE = [
  "piece", "ordrePiece", "ordre", "element", "etatEntree", "obsEntree", "etatSortie", "obsSortie",
  "travaux", "domaine", "categorieId", "pctLocataire", "pctModifie", "quantite", "unite",
  "prixUnitaireCentimes", "surDevis", "montantDevisCentimes", "devisDocumentId", "origine",
  "posteId", "aVerifier", "detailMenage", "detailDetartrage",
] as const;

/** Le devis référencé doit appartenir au même dossier que la ligne. */
async function exigerDevisDuDossier(dossierId: string, devisDocumentId?: string | null) {
  if (!devisDocumentId) return;
  const doc = await prisma.document.findFirst({
    where: { id: devisDocumentId, dossierId },
    select: { id: true },
  });
  if (!doc) throw new NonTrouve("Document introuvable");
}

export function listerDossiers(
  agenceId: string,
  { recherche, statut, rangement = "ACTIFS" }: { recherche?: string; statut?: Statut; rangement?: Rangement },
) {
  const q = recherche?.trim();
  return prisma.dossier.findMany({
    where: {
      agenceId,
      ...FILTRE_RANGEMENT[rangement],
      ...(statut ? { statut } : {}),
      ...(q
        ? {
            OR: [
              { adresseLogement: { contains: q, mode: "insensitive" } },
              { locataireNom: { contains: q, mode: "insensitive" } },
              { proprietaireNom: { contains: q, mode: "insensitive" } },
              { nom: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: rangement === "CORBEILLE" ? { supprimeLe: "desc" } : { creeLe: "desc" },
  });
}

/** Liste principale, archives ou corbeille. */
export type Rangement = "ACTIFS" | "ARCHIVES" | "CORBEILLE";
const FILTRE_RANGEMENT: Record<Rangement, Prisma.DossierWhereInput> = {
  ACTIFS: { archiveLe: null, supprimeLe: null },
  ARCHIVES: { archiveLe: { not: null }, supprimeLe: null },
  CORBEILLE: { supprimeLe: { not: null } },
};

export const compterCorbeille = (agenceId: string) => prisma.dossier.count({ where: { agenceId, ...FILTRE_RANGEMENT.CORBEILLE } });

export async function compteurs(agenceId: string) {
  const groupes = await prisma.dossier.groupBy({
    by: ["statut"],
    where: { agenceId, ...FILTRE_RANGEMENT.ACTIFS },
    _count: { _all: true },
  });
  const n = (s: Statut) => groupes.find((g) => g.statut === s)?._count._all ?? 0;
  return { aTraiter: n("A_TRAITER"), enCours: n("EN_COURS"), valides: n("VALIDE") };
}

export function lireDossier(agenceId: string, id: string) {
  return prisma.dossier.findFirst({
    where: { id, agenceId },
    include: {
      documents: true,
      photos: true,
      lignes: { orderBy: [{ ordrePiece: "asc" }, { ordre: "asc" }], include: { photos: true } },
      autresRetenues: true,
    },
  });
}

export function creerDossier(agenceId: string, data: DonneesDossier) {
  return prisma.dossier.create({ data: { ...choisir<DonneesDossier>(data, CHAMPS_DOSSIER), agenceId } });
}

export async function majDossier(agenceId: string, id: string, patch: DonneesDossier) {
  const data = choisir<DonneesDossier>(patch, CHAMPS_DOSSIER);
  if (Object.keys(data).length > 0) {
    const { count } = await prisma.dossier.updateMany({ where: { id, agenceId }, data });
    if (count === 0) throw new NonTrouve("Dossier introuvable");
  }
  const d = await prisma.dossier.findFirst({ where: { id, agenceId } });
  if (!d) throw new NonTrouve("Dossier introuvable");
  return d;
}

export async function supprimerDossier(agenceId: string, id: string) {
  const { count } = await prisma.dossier.deleteMany({ where: { id, agenceId } });
  if (count === 0) throw new NonTrouve("Dossier introuvable");
}

export async function majLigne(agenceId: string, ligneId: string, patch: DonneesLigne) {
  const ligne = await prisma.ligne.findFirst({
    where: { id: ligneId, dossier: { agenceId } },
    select: { dossierId: true },
  });
  if (!ligne) throw new NonTrouve("Ligne introuvable");
  await exigerDevisDuDossier(ligne.dossierId, patch.devisDocumentId);
  const data = choisir<DonneesLigne>(patch, CHAMPS_LIGNE);
  if (Object.keys(data).length > 0) {
    const { count } = await prisma.ligne.updateMany({
      where: { id: ligneId, dossier: { agenceId } },
      data,
    });
    if (count === 0) throw new NonTrouve("Ligne introuvable");
  }
  const l = await prisma.ligne.findFirst({ where: { id: ligneId, dossier: { agenceId } } });
  if (!l) throw new NonTrouve("Ligne introuvable");
  return l;
}

export async function ajouterLigne(agenceId: string, dossierId: string, data: NouvelleLigne) {
  await exigerDossier(agenceId, dossierId);
  await exigerDevisDuDossier(dossierId, data.devisDocumentId);
  return prisma.ligne.create({
    data: { ...choisir<NouvelleLigne>(data, CHAMPS_LIGNE), dossierId },
  });
}

export async function supprimerLigne(agenceId: string, ligneId: string) {
  const { count } = await prisma.ligne.deleteMany({
    where: { id: ligneId, dossier: { agenceId } },
  });
  if (count === 0) throw new NonTrouve("Ligne introuvable");
}

export async function ajouterAutreRetenue(
  agenceId: string,
  dossierId: string,
  data: { libelle: string; montantCentimes: number },
) {
  await exigerDossier(agenceId, dossierId);
  return prisma.autreRetenue.create({
    data: { libelle: data.libelle, montantCentimes: data.montantCentimes, dossierId },
  });
}

export async function supprimerAutreRetenue(agenceId: string, id: string) {
  const { count } = await prisma.autreRetenue.deleteMany({
    where: { id, dossier: { agenceId } },
  });
  if (count === 0) throw new NonTrouve("Retenue introuvable");
}

/**
 * Nombre de dossiers dont l'analyse s'est terminée dans le mois civil de `mois`.
 * Bornes en UTC pour l'instant (à passer en Europe/Paris plus tard).
 */
export function dossiersAnalysesDuMois(agenceId: string, mois: Date) {
  const debut = new Date(Date.UTC(mois.getUTCFullYear(), mois.getUTCMonth(), 1));
  const fin = new Date(Date.UTC(mois.getUTCFullYear(), mois.getUTCMonth() + 1, 1));
  return prisma.dossier.count({
    where: { agenceId, analyseTermineeLe: { gte: debut, lt: fin } },
  });
}
