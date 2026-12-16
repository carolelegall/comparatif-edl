import { Prisma } from "@prisma/client";
import { prisma } from "@/src/db";
import { envOuDefaut } from "@/src/config/env";

/** Dépense d'IA d'un mois (heure de Paris). */
export type MoisConsommation = {
  /** « 2026-12 » */
  mois: string;
  /** Analyses arrivées au bout (comparaison faite). */
  analyses: number;
  /** Appels comptés, y compris ceux d'analyses interrompues ou relancées. */
  appels: number;
  coutUsd: number;
};

/** Taux de conversion indicatif dollar → euro (variable TAUX_USD_EUR, 0,92 par défaut). */
export const tauxUsdEur = () => Number(envOuDefaut("TAUX_USD_EUR", "0.92")) || 0.92;

type Ligne = { agenceId: string; mois: string; analyses: bigint; appels: bigint; cout: bigint | null };

async function parMois(agenceId: string | null, depuis: Date): Promise<Ligne[]> {
  const filtre = agenceId ? Prisma.sql`AND "agenceId" = ${agenceId}` : Prisma.empty;
  return prisma.$queryRaw<Ligne[]>`
    SELECT "agenceId",
           to_char(("creeLe" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Paris', 'YYYY-MM') AS mois,
           COUNT(DISTINCT ("dossierId", "analyseLe")) FILTER (WHERE etape = 'COMPARAISON') AS analyses,
           COUNT(*) AS appels,
           SUM("coutMicroUsd") AS cout
    FROM "ConsommationIA"
    WHERE "creeLe" >= ${depuis} ${filtre}
    GROUP BY "agenceId", mois
    ORDER BY mois DESC`;
}

const versMois = (l: Ligne): MoisConsommation => ({
  mois: l.mois, analyses: Number(l.analyses), appels: Number(l.appels), coutUsd: Number(l.cout ?? 0) / 1_000_000,
});

/** Les 12 derniers mois d'une agence, du plus récent au plus ancien. */
export async function consommationAgence(agenceId: string, maintenant = new Date()): Promise<MoisConsommation[]> {
  const depuis = new Date(maintenant.getTime() - 366 * 86_400_000);
  return (await parMois(agenceId, depuis)).map(versMois);
}

/** Toutes les agences (pour l'administratrice) : nom et mois. */
export async function consommationToutes(depuis: Date): Promise<{ agence: string; mois: MoisConsommation[] }[]> {
  const lignes = await parMois(null, depuis);
  const agences = await prisma.agence.findMany({ where: { id: { in: [...new Set(lignes.map((l) => l.agenceId))] } }, select: { id: true, nom: true, nomCommercial: true } });
  const noms = new Map(agences.map((a) => [a.id, a.nomCommercial?.trim() || a.nom]));
  const par = new Map<string, MoisConsommation[]>();
  for (const l of lignes) par.set(l.agenceId, [...(par.get(l.agenceId) ?? []), versMois(l)]);
  return [...par.entries()].map(([id, mois]) => ({ agence: noms.get(id) ?? id, mois }));
}
