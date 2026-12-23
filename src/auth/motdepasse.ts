import argon2 from "argon2";

export const LONGUEUR_MIN_MOT_DE_PASSE = 12;

const OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export async function hacherMotDePasse(mdp: string): Promise<string> {
  if (mdp.length < LONGUEUR_MIN_MOT_DE_PASSE) {
    throw new Error(`Le mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`);
  }
  return argon2.hash(mdp, OPTIONS);
}

export async function verifierMotDePasse(hash: string, mdp: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, mdp);
  } catch {
    return false; // hash illisible : refus
  }
}

let hashFactice: Promise<string> | undefined;

/** Vérification factice (même coût) pour qu'un e-mail inconnu ne se distingue pas par le temps de réponse. */
export async function verificationFactice(mdp: string): Promise<void> {
  hashFactice ??= argon2.hash("mot-de-passe-factice-non-utilise", OPTIONS);
  await verifierMotDePasse(await hashFactice, mdp);
}
