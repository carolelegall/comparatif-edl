import { prisma } from "@/src/db";
import { creerAgence } from "@/src/agence/creer";
import { envoyerInvitation } from "./reinitialisation";
import { limiter } from "./limiteur";

const HEURE_MS = 60 * 60_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ResultatInscription = { ok: true } | { ok: false; raison: "LIMITE" | "INVALIDE" };

/**
 * Inscription en ligne : crée un compte en essai gratuit et envoie le lien pour choisir son mot de passe
 * (ce lien prouve aussi que l'adresse appartient bien à la personne).
 * Même réponse si l'adresse a déjà un compte : on ne révèle pas quelles adresses sont inscrites.
 * Si l'e-mail ne part pas, le compte est supprimé pour que la personne puisse réessayer.
 */
export async function inscrire(nomBrut: string, emailBrut: string, ip: string | null): Promise<ResultatInscription> {
  const nom = nomBrut.trim().replace(/\s+/g, " ");
  const email = emailBrut.trim().toLowerCase();
  if (nom.length < 2 || nom.length > 120 || email.length > 320 || !EMAIL.test(email)) return { ok: false, raison: "INVALIDE" };
  const okIp = ip ? limiter(`inscription:ip:${ip}`, 5, HEURE_MS) : true;
  const okEmail = limiter(`inscription:email:${email}`, 3, HEURE_MS);
  if (!okIp || !okEmail) return { ok: false, raison: "LIMITE" };

  if (await prisma.agence.findUnique({ where: { email }, select: { id: true } })) return { ok: true };
  const { id } = await creerAgence(nom, email);
  try {
    await envoyerInvitation(id);
  } catch (e) {
    await prisma.agence.delete({ where: { id } }).catch(() => {});
    throw e;
  }
  return { ok: true };
}
