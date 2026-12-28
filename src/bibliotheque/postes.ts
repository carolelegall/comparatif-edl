import type { Poste, Prisma } from "@prisma/client";
import { prisma } from "@/src/db";

type Client = Prisma.TransactionClient | typeof prisma;

/**
 * Bibliothèque d'une agence : les postes communs (avec ses propres prix quand elle en a fixé) et ses postes à elle.
 * Mêmes objets que `Poste` : le reste du code (analyse, détartrage, points de sécurité) n'a rien à savoir de plus.
 */
export async function postesAgence(agenceId: string, db: Client = prisma): Promise<Poste[]> {
  const [postes, prix] = await Promise.all([
    db.poste.findMany({ where: { actif: true, OR: [{ agenceId: null }, { agenceId }] } }),
    db.prixAgence.findMany({ where: { agenceId } }),
  ]);
  const parPoste = new Map(prix.map((p) => [p.posteId, p]));
  return postes.map((p) => {
    const a = parPoste.get(p.id);
    if (!a) return p;
    return { ...p, prixCentimes: a.prixCentimes ?? p.prixCentimes, surDevisParDefaut: a.surDevis ?? p.surDevisParDefaut, tauxTva: a.tauxTva ?? p.tauxTva };
  });
}

/** Un poste de la bibliothèque de l'agence, par code (null s'il n'existe pas ou appartient à une autre agence). */
export async function posteAgenceParCode(agenceId: string, code: string, db: Client = prisma): Promise<Poste | null> {
  const p = await db.poste.findFirst({ where: { code, OR: [{ agenceId: null }, { agenceId }] } });
  return p ? appliquerPrix(agenceId, p, db) : null;
}

/** Un poste par identifiant, au prix de l'agence. */
export async function posteAgenceParId(agenceId: string, id: string, db: Client = prisma): Promise<Poste | null> {
  const p = await db.poste.findFirst({ where: { id, OR: [{ agenceId: null }, { agenceId }] } });
  return p ? appliquerPrix(agenceId, p, db) : null;
}

async function appliquerPrix(agenceId: string, p: Poste, db: Client): Promise<Poste> {
  if (p.agenceId) return p;
  const a = await db.prixAgence.findUnique({ where: { agenceId_posteId: { agenceId, posteId: p.id } } });
  return a ? { ...p, prixCentimes: a.prixCentimes ?? p.prixCentimes, surDevisParDefaut: a.surDevis ?? p.surDevisParDefaut, tauxTva: a.tauxTva ?? p.tauxTva } : p;
}
