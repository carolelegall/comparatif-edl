import type { Prisma, Statut } from "@prisma/client";
import { prisma } from "@/src/db";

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

async function exigerLigne(agenceId: string, id: string) {
  const l = await prisma.ligne.findFirst({
    where: { id, dossier: { agenceId } },
    select: { id: true },
  });
  if (!l) throw new NonTrouve("Ligne introuvable");
}

async function exigerRetenue(agenceId: string, id: string) {
  const r = await prisma.autreRetenue.findFirst({
    where: { id, dossier: { agenceId } },
    select: { id: true },
  });
  if (!r) throw new NonTrouve("Retenue introuvable");
}

export function listerDossiers(
  agenceId: string,
  { recherche, statut }: { recherche?: string; statut?: Statut },
) {
  const q = recherche?.trim();
  return prisma.dossier.findMany({
    where: {
      agenceId,
      ...(statut ? { statut } : {}),
      ...(q
        ? {
            OR: [
              { adresseLogement: { contains: q, mode: "insensitive" } },
              { locataireNom: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { creeLe: "desc" },
  });
}

export async function compteurs(agenceId: string) {
  const groupes = await prisma.dossier.groupBy({
    by: ["statut"],
    where: { agenceId },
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

// L'agence est toujours imposée par la fonction : jamais lue dans `data`/`patch`.
type DonneesDossier = Omit<Prisma.DossierUncheckedCreateInput, "id" | "agenceId">;

export function creerDossier(agenceId: string, data: DonneesDossier) {
  return prisma.dossier.create({ data: { ...data, agenceId } });
}

export async function majDossier(
  agenceId: string,
  id: string,
  patch: Omit<Prisma.DossierUncheckedUpdateInput, "id" | "agenceId">,
) {
  await exigerDossier(agenceId, id);
  return prisma.dossier.update({ where: { id }, data: patch });
}

export async function supprimerDossier(agenceId: string, id: string) {
  await exigerDossier(agenceId, id);
  await prisma.dossier.delete({ where: { id } });
}

export async function majLigne(
  agenceId: string,
  ligneId: string,
  patch: Omit<Prisma.LigneUncheckedUpdateInput, "id" | "dossierId">,
) {
  await exigerLigne(agenceId, ligneId);
  return prisma.ligne.update({ where: { id: ligneId }, data: patch });
}

export async function ajouterLigne(
  agenceId: string,
  dossierId: string,
  data: Omit<Prisma.LigneUncheckedCreateInput, "id" | "dossierId">,
) {
  await exigerDossier(agenceId, dossierId);
  return prisma.ligne.create({ data: { ...data, dossierId } });
}

export async function supprimerLigne(agenceId: string, ligneId: string) {
  await exigerLigne(agenceId, ligneId);
  await prisma.ligne.delete({ where: { id: ligneId } });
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
  await exigerRetenue(agenceId, id);
  await prisma.autreRetenue.delete({ where: { id } });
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
