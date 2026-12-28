import { hashJeton, nouveauJeton } from "@/src/auth/jetons";
import { prisma } from "@/src/db";

export const DUREE_JETON_IMPRESSION_MS = 60_000;

/** Crée un jeton à usage unique (60 s) lié à l'agence et au dossier ; seule son empreinte est stockée. Purge les jetons expirés. */
export async function creerJetonImpression(agenceId: string, dossierId: string): Promise<string> {
  const jeton = nouveauJeton();
  const maintenant = Date.now();
  await prisma.jetonImpression.deleteMany({ where: { expireLe: { lt: new Date(maintenant) } } });
  await prisma.jetonImpression.create({
    data: { hash: hashJeton(jeton), agenceId, dossierId, expireLe: new Date(maintenant + DUREE_JETON_IMPRESSION_MS) },
  });
  return jeton;
}

/**
 * Consomme le jeton : une seule instruction conditionnelle (non utilisé, non expiré, bon dossier), donc atomique.
 * Renvoie l'agence propriétaire, ou null si le jeton est inconnu, déjà utilisé, expiré ou lié à un autre dossier.
 */
export async function consommerJetonImpression(jeton: string, dossierId: string): Promise<{ agenceId: string } | null> {
  if (!jeton || jeton.length > 200) return null;
  const lignes = await prisma.$queryRaw<{ agenceId: string }[]>`
    UPDATE "JetonImpression" SET "utiliseLe" = NOW()
    WHERE "hash" = ${hashJeton(jeton)} AND "dossierId" = ${dossierId} AND "utiliseLe" IS NULL AND "expireLe" > NOW()
    RETURNING "agenceId"`;
  return lignes[0] ? { agenceId: lignes[0].agenceId } : null;
}
