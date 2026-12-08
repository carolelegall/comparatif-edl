import { createHash, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { prisma } from "@/src/db";
import { hacherMotDePasse, verifierMotDePasse } from "@/src/auth/motdepasse";
import { demarrerConnexion, validerCode } from "@/src/auth/otp";
import { sessionDepuisJeton } from "@/src/auth/session";
import { limiter, reinitialiserLimiteurs } from "@/src/auth/limiteur";
import { dernierCodeEnvoye, mailsEnvoyes, viderMails } from "@/src/mail/envoyer";

const MDP = "un-mot-de-passe-solide-42";
const UA = "Mozilla/5.0 (test)";
let compteurIp = 0;
const nouvelleIp = () => `10.0.0.${++compteurIp}`;

async function creerAgenceConnexion(options: { suspendue?: boolean } = {}) {
  return prisma.agence.create({
    data: {
      nom: "Agence connexion",
      email: `${randomUUID()}@test.fr`,
      motDePasseHash: await hacherMotDePasse(MDP),
      suspendue: options.suspendue ?? false,
    },
  });
}

async function seConnecter(email: string) {
  const ip = nouvelleIp();
  const r = await demarrerConnexion(email, MDP, ip);
  if (!r.ok) throw new Error(`demarrerConnexion : ${r.raison}`);
  const v = await validerCode(r.jetonEtape, dernierCodeEnvoye()!, ip, UA);
  if (!v.ok) throw new Error(`validerCode : ${v.raison}`);
  return v.jetonSession;
}

beforeEach(() => {
  reinitialiserLimiteurs();
  viderMails();
});

describe("mot de passe", () => {
  test("argon2id, vérification, longueur minimale", async () => {
    const hash = await hacherMotDePasse(MDP);
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifierMotDePasse(hash, MDP)).toBe(true);
    expect(await verifierMotDePasse(hash, "autre-mot-de-passe")).toBe(false);
    await expect(hacherMotDePasse("court")).rejects.toThrow();
  });
});

describe("connexion", () => {
  test("connexion en deux temps", async () => {
    const a = await creerAgenceConnexion();
    const ip = nouvelleIp();
    const r = await demarrerConnexion(a.email, MDP, ip);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const code = dernierCodeEnvoye()!;
    expect(code).toMatch(/^\d{6}$/);
    const v = await validerCode(r.jetonEtape, code, ip, UA);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(await sessionDepuisJeton(v.jetonSession)).toEqual({ agenceId: a.id, agenceNom: a.nom });
    // stockage : seul le hash du jeton, jamais le jeton ni le code en clair
    const s = await prisma.session.findFirstOrThrow({ where: { agenceId: a.id } });
    expect(s.jetonHash).toBe(createHash("sha256").update(v.jetonSession).digest("hex"));
    expect(s.jetonHash).not.toBe(v.jetonSession);
    expect(await prisma.codeOtp.count({ where: { agenceId: a.id } })).toBe(0);
  });

  test("le code est à usage unique", async () => {
    const a = await creerAgenceConnexion();
    const ip = nouvelleIp();
    const r = await demarrerConnexion(a.email, MDP, ip);
    if (!r.ok) throw new Error("connexion refusée");
    const code = dernierCodeEnvoye()!;
    expect((await validerCode(r.jetonEtape, code, ip, UA)).ok).toBe(true);
    expect(await validerCode(r.jetonEtape, code, ip, UA)).toEqual({ ok: false, raison: "EXPIRE" });
  });

  test("session unique", async () => {
    const a = await creerAgenceConnexion();
    const s1 = await seConnecter(a.email);
    const s2 = await seConnecter(a.email);
    expect(await sessionDepuisJeton(s1)).toBeNull();
    expect(await sessionDepuisJeton(s2)).not.toBeNull();
    expect(await prisma.session.count({ where: { agenceId: a.id } })).toBe(1);
    const dernier = mailsEnvoyes().at(-1)!;
    expect(dernier.sujet).toMatch(/Nouvelle connexion/);
    expect(dernier.a).toBe(a.email);
    expect(dernier.texte).toContain("Si ce n'est pas vous");
  });

  test("identifiants faux : message générique, y compris e-mail inconnu", async () => {
    const a = await creerAgenceConnexion();
    expect(await demarrerConnexion(a.email, "mauvais-mot-de-passe", nouvelleIp())).toEqual({ ok: false, raison: "IDENTIFIANTS" });
    expect(await demarrerConnexion("inconnu@test.fr", MDP, nouvelleIp())).toEqual({ ok: false, raison: "IDENTIFIANTS" });
    expect(mailsEnvoyes()).toHaveLength(0);
  });

  test("limite", async () => {
    const a = await creerAgenceConnexion();
    const ip = nouvelleIp();
    for (let i = 0; i < 5; i++) await demarrerConnexion(a.email, "faux", ip);
    expect(await demarrerConnexion(a.email, MDP, ip)).toEqual({ ok: false, raison: "LIMITE" });
  });

  test("limite par IP, quel que soit l'e-mail", async () => {
    const ip = nouvelleIp();
    for (let i = 0; i < 5; i++) await demarrerConnexion(`${randomUUID()}@test.fr`, "faux", ip);
    const a = await creerAgenceConnexion();
    expect(await demarrerConnexion(a.email, MDP, ip)).toEqual({ ok: false, raison: "LIMITE" });
  });

  test("code faux 5 fois", async () => {
    const a = await creerAgenceConnexion();
    const ip = nouvelleIp();
    const r = await demarrerConnexion(a.email, MDP, ip);
    if (!r.ok) throw new Error("connexion refusée");
    const bon = dernierCodeEnvoye()!;
    const faux = bon === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect(await validerCode(r.jetonEtape, faux, ip, UA)).toEqual({ ok: false, raison: "CODE" });
    expect(await validerCode(r.jetonEtape, bon, ip, UA)).toEqual({ ok: false, raison: "TROP_DE_TENTATIVES" });
    expect(await prisma.session.count({ where: { agenceId: a.id } })).toBe(0);
  });

  test("code expiré", async () => {
    const a = await creerAgenceConnexion();
    const ip = nouvelleIp();
    const r = await demarrerConnexion(a.email, MDP, ip);
    if (!r.ok) throw new Error("connexion refusée");
    await prisma.codeOtp.updateMany({ where: { agenceId: a.id }, data: { expireLe: new Date(Date.now() - 1000) } });
    expect(await validerCode(r.jetonEtape, dernierCodeEnvoye()!, ip, UA)).toEqual({ ok: false, raison: "EXPIRE" });
  });

  test("un nouveau démarrage invalide les codes précédents", async () => {
    const a = await creerAgenceConnexion();
    const ip = nouvelleIp();
    const r1 = await demarrerConnexion(a.email, MDP, ip);
    const code1 = dernierCodeEnvoye()!;
    const r2 = await demarrerConnexion(a.email, MDP, ip);
    if (!r1.ok || !r2.ok) throw new Error("connexion refusée");
    expect(await validerCode(r1.jetonEtape, code1, ip, UA)).toEqual({ ok: false, raison: "EXPIRE" });
    expect((await validerCode(r2.jetonEtape, dernierCodeEnvoye()!, ip, UA)).ok).toBe(true);
  });

  test("jeton d'étape inconnu", async () => {
    expect(await validerCode("n-importe-quoi", "123456", nouvelleIp(), UA)).toEqual({ ok: false, raison: "EXPIRE" });
  });

  test("compte suspendu", async () => {
    const a = await creerAgenceConnexion({ suspendue: true });
    expect(await demarrerConnexion(a.email, MDP, nouvelleIp())).toEqual({ ok: false, raison: "SUSPENDU" });
    // pas de fuite d'état sans le bon mot de passe
    expect(await demarrerConnexion(a.email, "mauvais-mot-de-passe", nouvelleIp())).toEqual({ ok: false, raison: "IDENTIFIANTS" });
    expect(mailsEnvoyes()).toHaveLength(0);
  });
});

describe("session", () => {
  test("expirée ou inconnue : null", async () => {
    const a = await creerAgenceConnexion();
    const s = await seConnecter(a.email);
    expect(await sessionDepuisJeton("inconnu")).toBeNull();
    await prisma.session.updateMany({ where: { agenceId: a.id }, data: { expireLe: new Date(Date.now() - 1000) } });
    expect(await sessionDepuisJeton(s)).toBeNull();
  });

  test("expiration glissante : prolongée si plus d'une heure s'est écoulée", async () => {
    const a = await creerAgenceConnexion();
    const s = await seConnecter(a.email);
    const avant = await prisma.session.findFirstOrThrow({ where: { agenceId: a.id } });
    // utilisée il y a moins d'une heure : inchangée
    await sessionDepuisJeton(s);
    expect((await prisma.session.findFirstOrThrow({ where: { agenceId: a.id } })).expireLe).toEqual(avant.expireLe);
    // dernière prolongation il y a plus d'une heure : prolongée
    const vieux = new Date(Date.now() + 5 * 3600_000);
    await prisma.session.updateMany({ where: { agenceId: a.id }, data: { expireLe: vieux } });
    expect(await sessionDepuisJeton(s)).not.toBeNull();
    const apres = await prisma.session.findFirstOrThrow({ where: { agenceId: a.id } });
    expect(apres.expireLe.getTime()).toBeGreaterThan(vieux.getTime() + 6 * 3600_000);
  });

  test("agence suspendue après connexion : session refusée", async () => {
    const a = await creerAgenceConnexion();
    const s = await seConnecter(a.email);
    await prisma.agence.update({ where: { id: a.id }, data: { suspendue: true } });
    expect(await sessionDepuisJeton(s)).toBeNull();
  });
});

describe("limiteur", () => {
  test("bloque au-delà du maximum puis se rouvre après la fenêtre", () => {
    const cle = randomUUID();
    for (let i = 0; i < 3; i++) expect(limiter(cle, 3, 50)).toBe(true);
    expect(limiter(cle, 3, 50)).toBe(false);
    return new Promise<void>((fin) =>
      setTimeout(() => {
        expect(limiter(cle, 3, 50)).toBe(true);
        fin();
      }, 70),
    );
  });
});
