import { timingSafeEqual } from "node:crypto";
import { signer } from "@/src/auth/jetons";
import { prisma } from "@/src/db";
import { stockage } from "@/src/stockage/stockage";

const VALIDITE_MS = 30 * 60_000;

const aSigner = (agenceId: string, fichier: string, exp: number) => `logo-impression|${agenceId}|${fichier}|${exp}`;

/**
 * Adresse signée (30 min) du logo, pour le navigateur sans tête du PDF (sans session). Liée à l'agence et au fichier
 * du logo ; préfixe de signature distinct de celui des photos. null si l'agence n'a pas de logo.
 */
export function urlLogoImpression(agenceId: string, logoCle: string | null, maintenant = Date.now()): string | null {
  if (!logoCle) return null;
  const fichier = logoCle.split("/").pop()!;
  const exp = maintenant + VALIDITE_MS;
  return `/logo-agence/${encodeURIComponent(agenceId)}?f=${encodeURIComponent(fichier)}&exp=${exp}&sig=${signer(aSigner(agenceId, fichier, exp))}`;
}

export function signatureLogoValide(agenceId: string, fichier: string | null, exp: string | null, sig: string | null, maintenant = Date.now()): boolean {
  if (!fichier || !exp || !sig || !/^\d{10,16}$/.test(exp) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Number(exp) < maintenant) return false;
  const attendue = Buffer.from(signer(aSigner(agenceId, fichier, Number(exp))), "hex");
  return timingSafeEqual(attendue, Buffer.from(sig, "hex"));
}

/** Logo si `fichier` est bien celui que l'agence a actuellement (un logo remplacé ou retiré n'est plus servi) ; sinon null. */
export async function lireLogoImpression(agenceId: string, fichier: string): Promise<{ data: Buffer; mime: string } | null> {
  const a = await prisma.agence.findUnique({ where: { id: agenceId }, select: { logoCle: true, logoMime: true } });
  if (!a?.logoCle || !a.logoMime || a.logoCle.split("/").pop() !== fichier) return null;
  try {
    return { data: await stockage().lire(a.logoCle), mime: a.logoMime };
  } catch (e) {
    console.error("Logo illisible à l'impression", a.logoCle, e instanceof Error ? e.message : e);
    return null;
  }
}
