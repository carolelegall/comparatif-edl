import { env, portApplication } from "@/src/config/env";
import { prisma } from "@/src/db";
import { envoyerMail } from "@/src/mail/envoyer";
import { hashJeton, nouveauJeton } from "./jetons";
import { limiter } from "./limiteur";
import { hacherMotDePasse, LONGUEUR_MIN_MOT_DE_PASSE, verifierMotDePasse } from "./motdepasse";

/** Un lien de réinitialisation est valable 1 heure et ne sert qu'une fois. */
export const DUREE_LIEN_MS = 60 * 60_000;
const MAX_DEMANDES = 3;
const FENETRE_MS = 15 * 60_000;

/** Adresse publique du site, pour le lien envoyé par e-mail (jamais déduite de la requête : en-tête Host falsifiable). */
export function urlPublique(): string {
  const explicite = env("APP_URL_PUBLIQUE");
  if (explicite) return explicite.replace(/\/+$/, "");
  const domaine = env("DOMAINE");
  return domaine ? `https://${domaine}` : `http://localhost:${portApplication()}`;
}

/**
 * « Mot de passe oublié » : envoie un lien si l'adresse correspond à un compte actif. La réponse est la même dans
 * tous les cas (on ne révèle pas quelles adresses ont un compte), sauf si trop de demandes ont été faites.
 */
export async function demanderReinitialisation(emailBrut: string, ip: string | null): Promise<{ ok: true } | { ok: false; raison: "LIMITE" }> {
  const email = emailBrut.trim().toLowerCase();
  const okEmail = limiter(`reinit:email:${email}`, MAX_DEMANDES, FENETRE_MS);
  const okIp = ip ? limiter(`reinit:ip:${ip}`, MAX_DEMANDES * 3, FENETRE_MS) : true;
  if (!okEmail || !okIp) return { ok: false, raison: "LIMITE" };

  const agence = await prisma.agence.findUnique({ where: { email } });
  if (!agence || agence.suspendue) return { ok: true };

  const jeton = nouveauJeton();
  await prisma.$transaction([
    prisma.jetonReinitialisation.deleteMany({ where: { agenceId: agence.id } }),
    prisma.jetonReinitialisation.create({ data: { agenceId: agence.id, hash: hashJeton(jeton), expireLe: new Date(Date.now() + DUREE_LIEN_MS) } }),
  ]);
  const lien = `${urlPublique()}/reinitialisation?jeton=${encodeURIComponent(jeton)}`;
  await envoyerMail(
    agence.email,
    "chiffrEDL : réinitialisation de votre mot de passe",
    `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure, utilisable une seule fois) :\n\n${lien}\n\n` +
      "Si vous n'avez pas fait cette demande, ignorez ce message : votre mot de passe actuel reste valable.\n\nL'équipe chiffrEDL",
  );
  return { ok: true };
}

/** Une invitation (nouveau compte) laisse 7 jours pour choisir son mot de passe. */
export const DUREE_INVITATION_MS = 7 * 24 * 60 * 60_000;

/**
 * Nouveau compte : envoie un e-mail de bienvenue avec un lien pour choisir soi-même son mot de passe
 * (même mécanisme que « mot de passe oublié », valable 7 jours, usage unique).
 */
export async function envoyerInvitation(agenceId: string): Promise<void> {
  const agence = await prisma.agence.findUniqueOrThrow({ where: { id: agenceId } });
  const jeton = nouveauJeton();
  await prisma.$transaction([
    prisma.jetonReinitialisation.deleteMany({ where: { agenceId } }),
    prisma.jetonReinitialisation.create({ data: { agenceId, hash: hashJeton(jeton), expireLe: new Date(Date.now() + DUREE_INVITATION_MS) } }),
  ]);
  const lien = `${urlPublique()}/reinitialisation?jeton=${encodeURIComponent(jeton)}&bienvenue=1`;
  await envoyerMail(
    agence.email,
    "Bienvenue sur chiffrEDL : choisissez votre mot de passe",
    `Bonjour,\n\nUn compte chiffrEDL vient d'être créé pour vous (${agence.nom}).\n\n` +
      `Pour choisir votre mot de passe, ouvrez ce lien (valable 7 jours, utilisable une seule fois) :\n\n${lien}\n\n` +
      `Ensuite, connectez-vous sur ${urlPublique()} avec votre adresse e-mail et ce mot de passe : un code à 6 chiffres vous sera envoyé par e-mail à chaque connexion.\n\n` +
      "Si le lien a expiré, utilisez « Mot de passe oublié ? » sur la page de connexion.\n\nL'équipe chiffrEDL",
  );
}

export type ResultatReinitialisation = { ok: true } | { ok: false; raison: "LIEN_INVALIDE" | "TROP_COURT" };

/** Lien valable ? (page de choix du nouveau mot de passe). */
export async function lienValable(jeton: string): Promise<boolean> {
  const j = await prisma.jetonReinitialisation.findUnique({ where: { hash: hashJeton(jeton) }, include: { agence: { select: { suspendue: true } } } });
  return !!j && j.expireLe.getTime() > Date.now() && !j.agence.suspendue;
}

/**
 * Nouveau mot de passe à partir du lien : le lien est consommé, toutes les sessions ouvertes sont fermées
 * (y compris un éventuel intrus) et les compteurs d'échecs de code sont remis à zéro.
 */
export async function reinitialiserMotDePasse(jeton: string, nouveau: string): Promise<ResultatReinitialisation> {
  if (nouveau.length < LONGUEUR_MIN_MOT_DE_PASSE) return { ok: false, raison: "TROP_COURT" };
  const hash = await hacherMotDePasse(nouveau);
  return prisma.$transaction(async (tx) => {
    const j = await tx.jetonReinitialisation.findUnique({ where: { hash: hashJeton(jeton) }, include: { agence: { select: { suspendue: true } } } });
    if (!j || j.expireLe.getTime() <= Date.now() || j.agence.suspendue) return { ok: false, raison: "LIEN_INVALIDE" } as const;
    // Consommé avant tout : une seconde utilisation concurrente échoue (deleteMany sur la même ligne).
    const { count } = await tx.jetonReinitialisation.deleteMany({ where: { id: j.id } });
    if (count === 0) return { ok: false, raison: "LIEN_INVALIDE" } as const;
    await tx.jetonReinitialisation.deleteMany({ where: { agenceId: j.agenceId } });
    await tx.agence.update({ where: { id: j.agenceId }, data: { motDePasseHash: hash, echecsOtp: 0, echecsOtpDepuis: null } });
    await tx.session.deleteMany({ where: { agenceId: j.agenceId } });
    await tx.codeOtp.deleteMany({ where: { agenceId: j.agenceId } });
    return { ok: true } as const;
  });
}

export type ResultatChangement = { ok: true } | { ok: false; raison: "ACTUEL_INCORRECT" | "TROP_COURT" | "LIMITE" };

/** « Mon compte » : changer de mot de passe en donnant l'actuel. Les autres sessions sont fermées, pas celle en cours. */
export async function changerMotDePasse(agenceId: string, sessionId: string | null, actuel: string, nouveau: string): Promise<ResultatChangement> {
  if (!limiter(`changement:${agenceId}`, 5, FENETRE_MS)) return { ok: false, raison: "LIMITE" };
  const agence = await prisma.agence.findUniqueOrThrow({ where: { id: agenceId } });
  if (!(await verifierMotDePasse(agence.motDePasseHash, actuel))) return { ok: false, raison: "ACTUEL_INCORRECT" };
  if (nouveau.length < LONGUEUR_MIN_MOT_DE_PASSE) return { ok: false, raison: "TROP_COURT" };
  const hash = await hacherMotDePasse(nouveau);
  await prisma.$transaction([
    prisma.agence.update({ where: { id: agenceId }, data: { motDePasseHash: hash } }),
    prisma.session.deleteMany({ where: { agenceId, ...(sessionId ? { id: { not: sessionId } } : {}) } }),
    prisma.jetonReinitialisation.deleteMany({ where: { agenceId } }),
  ]);
  return { ok: true };
}
