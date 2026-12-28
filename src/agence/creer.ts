import { randomBytes } from "node:crypto";
import { prisma } from "@/src/db";
import { hacherMotDePasse } from "@/src/auth/motdepasse";

/**
 * Crée un compte d'agence avec un mot de passe aléatoire (24 caractères).
 * Utilisé par `npm run creer-compte` et par le test e2e du parcours complet.
 */
export async function creerAgence(nom: string, emailBrut: string): Promise<{ id: string; email: string; motDePasse: string }> {
  const email = emailBrut.trim().toLowerCase();
  const motDePasse = randomBytes(18).toString("base64url");
  const agence = await prisma.agence.create({ data: { nom, email, motDePasseHash: await hacherMotDePasse(motDePasse) } });
  return { id: agence.id, email, motDePasse };
}
