import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { prisma } from "@/src/db";
import { hacherMotDePasse, verifierMotDePasse } from "@/src/auth/motdepasse";
import { changerMotDePasse, demanderReinitialisation, envoyerInvitation, lienValable, reinitialiserMotDePasse, urlPublique } from "@/src/auth/reinitialisation";
import { reinitialiserLimiteurs } from "@/src/auth/limiteur";
import { mailsEnvoyes, viderMails } from "@/src/mail/envoyer";

const MDP = "ancien-mot-de-passe-42";
const NOUVEAU = "nouveau-mot-de-passe-42";

async function creerAgence(suspendue = false) {
  return prisma.agence.create({ data: { nom: "Agence", email: `${randomUUID()}@test.fr`, motDePasseHash: await hacherMotDePasse(MDP), suspendue } });
}
const jetonDuMail = () => {
  const m = mailsEnvoyes().at(-1)!;
  return decodeURIComponent(/jeton=([^\s]+)/.exec(m.texte)![1]);
};
const session = (agenceId: string) =>
  prisma.session.create({ data: { agenceId, jetonHash: randomUUID(), expireLe: new Date(Date.now() + 3600_000), userAgent: "t" } });

beforeEach(() => {
  viderMails();
  reinitialiserLimiteurs();
});

describe("mot de passe oublié", () => {
  test("lien envoyé, valable une seule fois ; nouveau mot de passe, sessions fermées", async () => {
    const a = await creerAgence();
    const s = await session(a.id);
    expect(await demanderReinitialisation(` ${a.email.toUpperCase()} `, "10.1.0.1")).toEqual({ ok: true });
    expect(mailsEnvoyes()).toHaveLength(1);
    expect(mailsEnvoyes()[0]).toMatchObject({ a: a.email, sujet: "chiffrEDL : réinitialisation de votre mot de passe" });
    expect(mailsEnvoyes()[0].texte).toContain(`${urlPublique()}/reinitialisation?jeton=`);
    const jeton = jetonDuMail();
    expect(await lienValable(jeton)).toBe(true);

    expect(await reinitialiserMotDePasse(jeton, "court")).toEqual({ ok: false, raison: "TROP_COURT" });
    expect(await reinitialiserMotDePasse(jeton, NOUVEAU)).toEqual({ ok: true });
    const apres = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(await verifierMotDePasse(apres.motDePasseHash, NOUVEAU)).toBe(true);
    expect(await prisma.session.count({ where: { id: s.id } })).toBe(0);
    // Déjà utilisé.
    expect(await lienValable(jeton)).toBe(false);
    expect(await reinitialiserMotDePasse(jeton, "encore-un-autre-mdp-42")).toEqual({ ok: false, raison: "LIEN_INVALIDE" });
  });

  test("adresse inconnue ou compte suspendu : même réponse, aucun e-mail", async () => {
    expect(await demanderReinitialisation("personne@inconnu.fr", "10.1.0.2")).toEqual({ ok: true });
    const suspendue = await creerAgence(true);
    expect(await demanderReinitialisation(suspendue.email, "10.1.0.2")).toEqual({ ok: true });
    expect(mailsEnvoyes()).toHaveLength(0);
  });

  test("lien expiré, nouvelle demande qui remplace l'ancienne, limite de demandes", async () => {
    const a = await creerAgence();
    await demanderReinitialisation(a.email, "10.1.0.3");
    const premier = jetonDuMail();
    await demanderReinitialisation(a.email, "10.1.0.3");
    const second = jetonDuMail();
    expect(await lienValable(premier)).toBe(false); // remplacé
    expect(await lienValable(second)).toBe(true);
    await prisma.jetonReinitialisation.updateMany({ where: { agenceId: a.id }, data: { expireLe: new Date(Date.now() - 1000) } });
    expect(await reinitialiserMotDePasse(second, NOUVEAU)).toEqual({ ok: false, raison: "LIEN_INVALIDE" });
    await demanderReinitialisation(a.email, "10.1.0.3");
    expect(await demanderReinitialisation(a.email, "10.1.0.3")).toEqual({ ok: false, raison: "LIMITE" });
  });
});

describe("changer de mot de passe (Mon compte)", () => {
  test("mot de passe actuel exigé ; la session en cours reste ouverte, les autres sont fermées", async () => {
    const a = await creerAgence();
    const courante = await session(a.id);
    const autre = await session(a.id);
    expect(await changerMotDePasse(a.id, courante.id, "faux-mot-de-passe-42", NOUVEAU)).toEqual({ ok: false, raison: "ACTUEL_INCORRECT" });
    expect(await changerMotDePasse(a.id, courante.id, MDP, "court")).toEqual({ ok: false, raison: "TROP_COURT" });
    expect(await changerMotDePasse(a.id, courante.id, MDP, NOUVEAU)).toEqual({ ok: true });
    const apres = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(await verifierMotDePasse(apres.motDePasseHash, NOUVEAU)).toBe(true);
    expect(await prisma.session.count({ where: { id: courante.id } })).toBe(1);
    expect(await prisma.session.count({ where: { id: autre.id } })).toBe(0);
  });
});

describe("invitation (nouveau compte)", () => {
  test("e-mail de bienvenue avec un lien valable 7 jours pour choisir son mot de passe", async () => {
    const a = await creerAgence();
    await envoyerInvitation(a.id);
    expect(mailsEnvoyes()).toHaveLength(1);
    expect(mailsEnvoyes()[0]).toMatchObject({ a: a.email, sujet: "Bienvenue sur chiffrEDL : choisissez votre mot de passe" });
    expect(mailsEnvoyes()[0].texte).toContain("&bienvenue=1");
    const jeton = decodeURIComponent(/jeton=([^&\s]+)/.exec(mailsEnvoyes()[0].texte)![1]);
    const j = await prisma.jetonReinitialisation.findFirstOrThrow({ where: { agenceId: a.id } });
    expect(j.expireLe.getTime() - Date.now()).toBeGreaterThan(6.9 * 24 * 3600_000);
    expect(await reinitialiserMotDePasse(jeton, NOUVEAU)).toEqual({ ok: true });
    const apres = await prisma.agence.findUniqueOrThrow({ where: { id: a.id } });
    expect(await verifierMotDePasse(apres.motDePasseHash, NOUVEAU)).toBe(true);
  });
});
