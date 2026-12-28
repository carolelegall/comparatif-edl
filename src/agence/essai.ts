import { prisma } from "@/src/db";

/** Nombre d'analyses offertes pendant l'essai gratuit. */
export const ANALYSES_ESSAI = 5;

export const MSG_ESSAI_TERMINE =
  "Votre essai gratuit est terminé (5 analyses offertes). Pour continuer, choisissez un abonnement dans « Abonnement ».";

export type EtatEssai = { essai: false } | { essai: true; utilisees: number; restantes: number };

export async function etatEssai(agenceId: string): Promise<EtatEssai> {
  const a = await prisma.agence.findUniqueOrThrow({ where: { id: agenceId }, select: { essai: true, analysesReussies: true } });
  if (!a.essai) return { essai: false };
  return { essai: true, utilisees: a.analysesReussies, restantes: Math.max(0, ANALYSES_ESSAI - a.analysesReussies) };
}

/**
 * Une nouvelle analyse est-elle permise ? En essai, les analyses réussies et celles en cours (sauf `sauf`)
 * comptent : on ne peut pas en lancer dix d'un coup pour dépasser les 5 offertes.
 */
export async function analysePermise(agenceId: string, sauf?: string): Promise<boolean> {
  const a = await prisma.agence.findUniqueOrThrow({ where: { id: agenceId }, select: { essai: true, analysesReussies: true } });
  if (!a.essai) return true;
  const enCours = await prisma.dossier.count({
    where: { agenceId, analyse: { in: ["EN_ATTENTE", "EN_COURS"] }, ...(sauf ? { id: { not: sauf } } : {}) },
  });
  return a.analysesReussies + enCours < ANALYSES_ESSAI;
}
