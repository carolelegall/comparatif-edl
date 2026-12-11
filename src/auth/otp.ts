import { timingSafeEqual, randomInt } from "node:crypto";
import { prisma } from "@/src/db";
import { envoyerMail } from "@/src/mail/envoyer";
import { hashCode, hashJeton, nouveauJeton } from "./jetons";
import { limiter, reinitialiserLimite } from "./limiteur";
import { verifierMotDePasse, verificationFactice } from "./motdepasse";
import { creerSession } from "./session";

export const DUREE_CODE_MS = 10 * 60_000;
export const MAX_TENTATIVES_CODE = 5;
const MAX_ESSAIS = 5;
const FENETRE_MS = 15 * 60_000;

const cleEmail = (email: string) => `connexion:email:${email}`;
const cleIp = (ip: string) => `connexion:ip:${ip}`;

export const MAX_ECHECS_OTP = 10;
const FENETRE_ECHECS_MS = 24 * 3600_000;

const verrouille = (a: { echecsOtp: number; echecsOtpDepuis: Date | null }) =>
  a.echecsOtp >= MAX_ECHECS_OTP && !!a.echecsOtpDepuis && Date.now() - a.echecsOtpDepuis.getTime() < FENETRE_ECHECS_MS;

/** Compteur persistant d'échecs de code par agence (fenêtre de 24 h) : empêche de deviner en relançant des connexions. */
async function enregistrerEchecOtp(agenceId: string): Promise<number> {
  const maintenant = new Date();
  const debut = await prisma.agence.updateMany({
    where: { id: agenceId, OR: [{ echecsOtpDepuis: null }, { echecsOtpDepuis: { lt: new Date(maintenant.getTime() - FENETRE_ECHECS_MS) } }] },
    data: { echecsOtp: 1, echecsOtpDepuis: maintenant },
  });
  if (debut.count > 0) return 1;
  const a = await prisma.agence.update({ where: { id: agenceId }, data: { echecsOtp: { increment: 1 } }, select: { echecsOtp: true } });
  return a.echecsOtp;
}

const nettoyerUserAgent = (ua: string) => ua.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").trim().slice(0, 200);

export type ResultatDemarrage = { ok: true; jetonEtape: string } | { ok: false; raison: "IDENTIFIANTS" | "LIMITE" | "SUSPENDU" };
export type ResultatValidation = { ok: true; jetonSession: string } | { ok: false; raison: "CODE" | "EXPIRE" | "TROP_DE_TENTATIVES" | "LIMITE" };

export async function demarrerConnexion(emailBrut: string, mdp: string, ip: string | null): Promise<ResultatDemarrage> {
  const email = emailBrut.trim().toLowerCase();
  // Les deux compteurs sont toujours incrémentés (pas de court-circuit).
  const okEmail = limiter(cleEmail(email), MAX_ESSAIS, FENETRE_MS);
  const okIp = ip ? limiter(cleIp(ip), MAX_ESSAIS, FENETRE_MS) : true; // IP inconnue : pas de limite par IP
  if (!okEmail || !okIp) return { ok: false, raison: "LIMITE" };

  const agence = await prisma.agence.findUnique({ where: { email } });
  if (!agence) {
    await verificationFactice(mdp);
    return { ok: false, raison: "IDENTIFIANTS" };
  }
  if (!(await verifierMotDePasse(agence.motDePasseHash, mdp))) return { ok: false, raison: "IDENTIFIANTS" };
  if (agence.suspendue) return { ok: false, raison: "SUSPENDU" };
  if (verrouille(agence)) return { ok: false, raison: "LIMITE" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const jetonEtape = nouveauJeton();
  await prisma.$transaction([
    prisma.codeOtp.deleteMany({ where: { agenceId: agence.id } }),
    prisma.codeOtp.create({
      data: {
        agenceId: agence.id,
        codeHash: hashCode(code),
        jetonEtapeHash: hashJeton(jetonEtape),
        expireLe: new Date(Date.now() + DUREE_CODE_MS),
      },
    }),
  ]);
  await envoyerMail(
    agence.email,
    "Votre code de connexion",
    `Votre code de connexion : ${code}\n\nIl est valable 10 minutes. Ne le communiquez à personne.\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
  );
  return { ok: true, jetonEtape };
}

export async function validerCode(jetonEtape: string, code: string, ip: string | null, userAgent: string): Promise<ResultatValidation> {
  const otp = await prisma.codeOtp.findUnique({ where: { jetonEtapeHash: hashJeton(jetonEtape) }, include: { agence: true } });
  if (!otp) return { ok: false, raison: "EXPIRE" };
  if (otp.expireLe.getTime() <= Date.now() || otp.agence.suspendue) {
    await prisma.codeOtp.deleteMany({ where: { id: otp.id } });
    return { ok: false, raison: "EXPIRE" };
  }
  if (verrouille(otp.agence)) return { ok: false, raison: "LIMITE" };
  // Incrément atomique avant comparaison : des essais parallèles ne dépassent pas le plafond.
  const reserve = await prisma.codeOtp.updateMany({
    where: { id: otp.id, tentatives: { lt: MAX_TENTATIVES_CODE } },
    data: { tentatives: { increment: 1 } },
  });
  if (reserve.count === 0) return { ok: false, raison: "TROP_DE_TENTATIVES" };

  const attendu = Buffer.from(otp.codeHash);
  const recu = Buffer.from(hashCode(code.trim()));
  if (attendu.length !== recu.length || !timingSafeEqual(attendu, recu)) {
    if ((await enregistrerEchecOtp(otp.agenceId)) === MAX_ECHECS_OTP) {
      try {
        await envoyerMail(
          otp.agence.email,
          "Trop de codes erronés sur votre compte",
          "Trop de codes de connexion erronés ont été saisis sur votre compte. Les connexions sont bloquées pendant 24 heures.\nSi ce n'est pas vous, changez votre mot de passe et contactez-nous.",
        );
      } catch (e) {
        console.error("Échec de l'e-mail d'alerte", e);
      }
    }
    return { ok: false, raison: "CODE" };
  }

  // Usage unique : seul l'appel qui supprime le code ouvre la session.
  const supprime = await prisma.codeOtp.deleteMany({ where: { id: otp.id } });
  if (supprime.count === 0) return { ok: false, raison: "EXPIRE" };

  // Session unique : toutes les autres sessions de l'agence sont révoquées.
  await prisma.session.deleteMany({ where: { agenceId: otp.agenceId } });
  const ua = nettoyerUserAgent(userAgent);
  const jetonSession = await creerSession(otp.agenceId, ip, ua);

  await prisma.agence.update({ where: { id: otp.agenceId }, data: { echecsOtp: 0, echecsOtpDepuis: null } });
  reinitialiserLimite(cleEmail(otp.agence.email));

  const quand = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date());
  try {
    await envoyerMail(
      otp.agence.email,
      "Nouvelle connexion à votre compte",
      `Une nouvelle connexion à votre compte vient d'avoir lieu.\n\nDate : ${quand}\nNavigateur : ${ua || "inconnu"}\n\nLes autres sessions ont été déconnectées.\nSi ce n'est pas vous, changez immédiatement votre mot de passe et contactez-nous.`,
    );
  } catch (e) {
    console.error("Échec de l'e-mail d'alerte de connexion", e);
  }
  return { ok: true, jetonSession };
}
