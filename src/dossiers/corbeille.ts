import { prisma } from "@/src/db";
import { NonTrouve } from "./depot";
import { supprimerDossierComplet } from "./pieces-jointes";

/** Un dossier mis à la corbeille est effacé définitivement après ce délai. */
export const JOURS_CORBEILLE = 30;
const JOUR_MS = 24 * 60 * 60 * 1000;

export const dateEffacement = (supprimeLe: Date) => new Date(supprimeLe.getTime() + JOURS_CORBEILLE * JOUR_MS);

async function maj(agenceId: string, id: string, where: object, data: { archiveLe?: Date | null; supprimeLe?: Date | null }) {
  const { count } = await prisma.dossier.updateMany({ where: { id, agenceId, ...where }, data });
  if (count === 0) throw new NonTrouve("Dossier introuvable");
}

/** Range le dossier dans les archives, ou l'en sort. */
export const archiver = (agenceId: string, id: string, archive: boolean) =>
  maj(agenceId, id, { supprimeLe: null }, { archiveLe: archive ? new Date() : null });

/** Met le dossier à la corbeille (récupérable pendant 30 jours). */
export const mettreALaCorbeille = (agenceId: string, id: string) =>
  maj(agenceId, id, { supprimeLe: null }, { supprimeLe: new Date() });

/** Sort le dossier de la corbeille : il retrouve sa place (liste principale ou archives). */
export const restaurer = (agenceId: string, id: string) =>
  maj(agenceId, id, { supprimeLe: { not: null } }, { supprimeLe: null });

/** Efface définitivement un dossier qui est dans la corbeille (base et fichiers). */
export async function supprimerDefinitivement(agenceId: string, id: string): Promise<void> {
  const d = await prisma.dossier.findFirst({ where: { id, agenceId, supprimeLe: { not: null } }, select: { id: true } });
  if (!d) throw new NonTrouve("Dossier introuvable");
  await supprimerDossierComplet(agenceId, id);
}

/** Efface les dossiers restés plus de 30 jours dans la corbeille (toutes agences). Renvoie le nombre effacé. */
export async function purgerCorbeille(maintenant = new Date()): Promise<number> {
  const limite = new Date(maintenant.getTime() - JOURS_CORBEILLE * JOUR_MS);
  const anciens = await prisma.dossier.findMany({ where: { supprimeLe: { lt: limite } }, select: { id: true, agenceId: true } });
  let n = 0;
  for (const d of anciens) {
    try {
      await supprimerDossierComplet(d.agenceId, d.id);
      n++;
    } catch (err) {
      if (!(err instanceof NonTrouve)) console.error("Corbeille : effacement impossible", d.id, err);
    }
  }
  return n;
}
